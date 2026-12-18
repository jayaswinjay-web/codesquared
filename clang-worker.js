/* Code Squared — C / C++ worker.
 *
 * Compiles with Clang 22 (via @live-codes/clang-wasm toolchain, loaded from
 * CDN) and executes the WASM program in this worker. stdin is a synchronous
 * callback that blocks on SharedArrayBuffer (Atomics.wait) until the user
 * types a line in the terminal, so scanf/cin behave interactively.
 * Requires the page to be cross-origin isolated (see _headers).
 */
'use strict';

var CLANG_VERSION = '0.3.0';
importScripts('https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@' + CLANG_VERSION + '/dist/clang-wasm-toolchain.global.js');

var toolchain = null;
var ctrl = null;
var data = null;
var pendingLines = [];
var pendingBytes = null;
var pendingPos = 0;
var eof = false;

function readChunk() {
  for (;;) {
    if (pendingBytes && pendingPos < pendingBytes.length) {
      var chunk = pendingBytes.slice(pendingPos);
      pendingPos = pendingBytes.length;
      return chunk;
    }
    if (pendingLines.length) {
      pendingBytes = new TextEncoder().encode(pendingLines.shift() + '\n');
      pendingPos = 0;
      continue;
    }
    if (eof) return null;
    postMessage({ type: 'stdin-request' });
    Atomics.wait(ctrl, 0, 0);
    var state = Atomics.load(ctrl, 0);
    if (state === 2) { eof = true; return null; }
    if (state === 1) {
      var len = Atomics.load(ctrl, 1);
      pendingBytes = data.slice(0, len);
      pendingPos = 0;
      Atomics.store(ctrl, 0, 0);
    }
  }
}

/* After a run, send any image files the program wrote (SVG text or binary
   PPM) to the page for the Visual output pane. Execution uses a fresh
   in-memory filesystem per run; the extraImports hook hands us that host
   before instantiation, so we can read guest files from its root tree. */
function captureImageFiles(host) {
  if (!host || !host.rootDirectory) return;
  var wanted = {
    'output.svg': 1, 'plot.svg': 1, 'chart.svg': 1, 'image.svg': 1,
    'output.ppm': 1, 'plot.ppm': 1, 'image.ppm': 1, 'chart.ppm': 1
  };
  function walk(dir, prefix, depth) {
    if (!dir || !dir.contents || depth > 6) return;
    try {
      dir.contents.forEach(function (entry, name) {
        var path = prefix + name;
        if (entry && entry.contents) {
          walk(entry, path + '/', depth + 1);
        } else if (wanted[name]) {
          var bytes = entry.data instanceof Uint8Array
            ? entry.data
            : new Uint8Array(entry.data || []);
          if (!bytes.length) return;
          if (name.slice(-4) === '.svg') {
            postMessage({
              type: 'image', mime: 'image/svg+xml',
              text: new TextDecoder().decode(bytes), caption: path
            });
          } else {
            postMessage({
              type: 'image', mime: 'image/x-ppm',
              bytes: bytes.slice().buffer, caption: path
            });
          }
        }
      });
    } catch (err) { /* ignore */ }
  }
  walk(host.rootDirectory, '/', 0);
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
    pendingBytes = null;
    pendingPos = 0;
    eof = false;
    try {
      var api = self.clangWasmToolchain;
      if (!toolchain) {
        toolchain = await api.createToolchain({
          baseUrl: m.baseUrl,
          onProgress: function (p) { postMessage({ type: 'progress', value: p }); }
        });
      }
      var isC = m.lang === 'c';
      await toolchain.lock(async function () {
        var captured = await toolchain.captureCompilerOutput(function () {
          return toolchain.runtime.compileArtifact(m.code, {
            language: isC ? 'C' : 'CPP',
            fileName: isC ? 'main.c' : 'main.cpp',
            compileArgs: [].concat(Array.prototype.slice.call(api.CLANG_DRIVER_DEFAULT_ARGS),
              [isC ? '-std=gnu23' : '-std=gnu++23'])
          });
        });
        if (captured.error) {
          var errors = api.compilerDiagnostics(captured.raw);
          if (!errors.length) errors = [String(captured.error && captured.error.message || captured.error)];
          postMessage({ type: 'compile-error', errors: errors });
          postMessage({ type: 'done', exitCode: null });
          return;
        }
        postMessage({ type: 'running' });
        var capturedHost = null;
        var res = await toolchain.execute(captured.result, {
          stdin: readChunk,
          stdout: function (c) { postMessage({ type: 'stdout', text: c }); },
          stderr: function (c) { postMessage({ type: 'stderr', text: c }); },
          extraImports: function (ctx) { capturedHost = ctx.host; return {}; }
        });
        captureImageFiles(capturedHost);
        postMessage({ type: 'done', exitCode: res.exitCode });
      });
    } catch (err) {
      postMessage({ type: 'error', message: String(err && err.message ? err.message : err) });
    }
  }
};
