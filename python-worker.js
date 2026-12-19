/* CODE SQUARED — Python worker.
 *
 * Runs Pyodide (CPython in WebAssembly) in a Web Worker so standard input
 * can block: when the program calls input(), the worker asks the page for
 * a line (SharedArrayBuffer + Atomics.wait) and resumes when the user types
 * one in the terminal. Main-thread UI stays responsive throughout.
 * Requires the page to be cross-origin isolated (see _headers).
 *
 * Input is served at LINE granularity through a replaced sys.stdin (see
 * STDIN_PRELUDE below): a byte-at-a-time C stdin callback deadlocks,
 * because C stdio keeps reading to fill its buffer even after the line
 * Python asked for. Whole-line short reads match real terminal behaviour.
 * The C-level stdin callback remains as a fallback for os.read(0) users.
 *
 * Also provides: Matplotlib figure capture (Agg PNGs sent to the page's
 * Visual output pane) and a small tkinter-compatible shim (Tk, Frame,
 * Label, Button, Entry, Canvas, StringVar, mainloop) rendered as real
 * HTML widgets by the page, since Pyodide does not ship tkinter.
 * GUI RPC uses ctrl[2..3] + data[] on the same SharedArrayBuffer.
 */
'use strict';

var PYODIDE_BASE = 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/';
importScripts(PYODIDE_BASE + 'pyodide.js');

var py = null;
var ctrl = null; // Int32Array(4) over SAB: [stdin state, stdin len, gui state, gui len]
var data = null; // Uint8Array(65536) over SAB at offset 16: payload bytes
var pendingLines = [];
var byteBuf = null;
var bytePos = 0;
var eof = false;

/* Preludes (stdin/stdout wrappers, matplotlib capture, tkinter shim) are
   shared with the main-thread replay engine in python-preludes.js. */
importScripts('./python-preludes.js');
var _pre = self.CS_PY_PRELUDES;
var STDIN_PRELUDE = _pre.STDIN_PRELUDE;
var MPL_PRELUDE = _pre.MPL_PRELUDE;
var MPL_CAPTURE = _pre.MPL_CAPTURE;
var TK_PRELUDE = _pre.TK_PRELUDE;

/* Blocking SAB helpers: stdin lines, C-level stdin bytes, and tkinter GUI
   RPC/event polling. These run inside the worker thread, so Atomics.wait
   pauses the program without freezing the page. */
function fetchLine() {
  if (pendingLines.length) return pendingLines.shift();
  if (eof) return null;
  postMessage({ type: 'stdin-request' });
  Atomics.store(ctrl, 0, 0);
  Atomics.wait(ctrl, 0, 0);
  var state = Atomics.load(ctrl, 0);
  if (state === 2) { eof = true; return null; }
  var len = Atomics.load(ctrl, 1);
  Atomics.store(ctrl, 0, 0);
  var text = new TextDecoder().decode(data.slice(0, len));
  if (text.slice(-1) === '\n') text = text.slice(0, -1);
  if (text.slice(-1) === '\r') text = text.slice(0, -1);
  return text;
}

function readByte() {
  if (byteBuf && bytePos < byteBuf.length) return byteBuf[bytePos++];
  byteBuf = null;
  bytePos = 0;
  var line = fetchLine();
  if (line === null) return null;
  byteBuf = new TextEncoder().encode(line + '\n');
  bytePos = 0;
  return byteBuf[bytePos++];
}

function guiCall(jsonStr) {
  var bytes = new TextEncoder().encode(String(jsonStr));
  var n = Math.min(bytes.length, 65535);
  data.set(bytes.subarray(0, n), 0);
  Atomics.store(ctrl, 3, n);
  Atomics.store(ctrl, 2, 0);
  postMessage({ type: 'gui-request' });
  Atomics.wait(ctrl, 2, 0);
  var rlen = Atomics.load(ctrl, 3);
  var rtext = new TextDecoder().decode(data.slice(0, rlen));
  Atomics.store(ctrl, 2, 0);
  return rtext;
}

function guiPoll() {
  Atomics.store(ctrl, 2, 0);
  postMessage({ type: 'gui-waiting' });
  Atomics.wait(ctrl, 2, 0);
  var rlen = Atomics.load(ctrl, 3);
  var rtext = new TextDecoder().decode(data.slice(0, rlen));
  Atomics.store(ctrl, 2, 0);
  return rtext;
}

function b64encodeBytes(bytes) {
  var bin = '';
  for (var i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

self.onmessage = async function (e) {
  var m = e.data;
  if (m.type === 'init') {
    ctrl = new Int32Array(m.sab, 0, 4);
    data = new Uint8Array(m.sab, 16, 65536);
    postMessage({ type: 'sab-ready' });
    return;
  }
  if (m.type === 'run') {
    pendingLines = (m.preloaded || []).slice();
    byteBuf = null;
    bytePos = 0;
    eof = false;
    try {
      if (!py) {
        postMessage({ type: 'progress', text: 'Loading Python runtime…' });
        py = await loadPyodide({ indexURL: PYODIDE_BASE });
        py.setStdin({ stdin: readByte });
        py.globals.set('_read_line_js', function () { return fetchLine(); });
        var decoders = { out: new TextDecoder(), err: new TextDecoder() };
        py.globals.set('_print_js', function (bytesProxy, isErr) {
          var u8 = bytesProxy;
          try { if (bytesProxy && bytesProxy.toJs) u8 = bytesProxy.toJs(); } catch (e) { /* keep raw */ }
          if (!(u8 instanceof Uint8Array)) {
            try { u8 = new Uint8Array(u8); } catch (e2) { return; }
          }
          var dec = isErr ? decoders.err : decoders.out;
          postMessage({ type: isErr ? 'stderr' : 'stdout', text: dec.decode(u8, { stream: true }) });
        });
        py.globals.set('_gui_call_js', guiCall);
        py.globals.set('_gui_poll_js', guiPoll);
        py.globals.set('_send_image', function (b64) {
          postMessage({ type: 'image', mime: 'image/png', data: b64, caption: 'Matplotlib figure' });
        });
        try { py.runPython(STDIN_PRELUDE); } catch (preludeErr) { /* fall back to C stdin */ }
        try {
          py.runPython([
            'import sys, types as _types',
            // Remove Pyodide's "unavailable module" marker so our shim can install.
            'for _k in ("tkinter","tkinter.ttk","tkinter.messagebox","_tkinter"):\n    sys.modules.pop(_k, None)',
          ].join('\n'));
          py.runPython(TK_PRELUDE);
        } catch (shimErr) { /* GUI unavailable */ }
      }
      if (m.packages && m.packages.length) {
        postMessage({ type: 'progress', text: 'Loading packages: ' + m.packages.join(', ') + '…' });
        await py.loadPackage(m.packages);
      }
      if (m.micropip && m.micropip.length) {
        postMessage({ type: 'progress', text: 'Installing packages: ' + m.micropip.join(', ') + '…' });
        try {
          await py.loadPackage(['micropip']);
          await py.runPythonAsync('import micropip\nawait micropip.install(' + JSON.stringify(m.micropip) + ')');
        } catch (micErr) {
          postMessage({ type: 'stdout', text: '[package install failed: ' + m.micropip.join(', ') + ']\n' });
        }
      }
      var wantsMatplotlib = (m.code && m.code.indexOf('matplotlib') >= 0) ||
        (m.packages && m.packages.indexOf('matplotlib') >= 0);
      if (wantsMatplotlib) {
        try { await py.loadPackage(['matplotlib']); } catch (mplErr) { /* ignore */ }
        try { py.runPython(MPL_PRELUDE); } catch (mplErr2) { /* ignore */ }
      }
      postMessage({ type: 'running' });
      await py.runPythonAsync(m.code);
      // Capture image files the program saved (cwd is /home/pyodide in
      // Pyodide, not /), then any open figures.
      try {
        var dirs = ['/'];
        try {
          var cwd = py.runPython("import os; os.getcwd()");
          if (cwd && cwd !== '/') dirs.push(String(cwd));
        } catch (e0) { /* ignore */ }
        var seenPaths = {};
        for (var di = 0; di < dirs.length; di++) {
          var names = py.FS.readdir(dirs[di]);
          for (var ni = 0; ni < names.length; ni++) {
            var nm = names[ni];
            if (!nm.endsWith('.png') && !nm.endsWith('.svg')) continue;
            var fpath = dirs[di] === '/' ? '/' + nm : dirs[di] + '/' + nm;
            if (seenPaths[fpath]) continue;
            seenPaths[fpath] = true;
            if (nm.endsWith('.png')) {
              var bytes = py.FS.readFile(fpath);
              postMessage({ type: 'image', mime: 'image/png', data: b64encodeBytes(bytes), caption: nm });
            } else {
              var svgBytes = py.FS.readFile(fpath);
              postMessage({ type: 'image', mime: 'image/svg+xml', text: new TextDecoder().decode(svgBytes), caption: nm });
            }
            try { py.FS.unlink(fpath); } catch (e2) { /* ignore */ }
          }
        }
      } catch (fsErr) { /* ignore */ }
      try { py.runPython(MPL_CAPTURE); } catch (capErr) { /* ignore */ }
      postMessage({ type: 'done', exitCode: 0 });
    } catch (err) {
      postMessage({ type: 'error', message: String(err && err.message ? err.message : err) });
    }
  }
};
