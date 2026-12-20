/* CODE SQUARED — Scala 3 engine (real Scala 3 compiler compiled to
 * WebAssembly, from univalence-xyz/scala3-on-wasm's browser IDE).
 *
 * The compiler, Scala.js linker and program all run inside
 * /vendor/scala/worker.js. Compiler assets (~62 MB: compiler Wasm image,
 * classpath jars, runtime IR) are served by toolchain-sw.js from the pinned
 * upstream commit and cached by the browser after the first download.
 *
 * Requires WebAssembly JSPI + GC + exception handling (Chrome/Edge 137+).
 * StdIn.readLine is interactive: the worker pauses with 'awaiting-input'
 * and resumes when we post the next terminal line.
 *
 * Exposed as window.CS_Scala with runScala(code, opts) and stop().
 */
(function () {
  'use strict';

  var worker = null;
  var readyPromise = null;
  var pending = null;

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker('/vendor/scala/worker.js', { type: 'module' });
    var readyResolve, readyReject;
    readyPromise = new Promise(function (resolve, reject) { readyResolve = resolve; readyReject = reject; });
    worker.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.type === 'ready') {
        readyResolve();
        return;
      }
      if (!pending) return;
      var p = pending;
      if (m.type === 'status') {
        if (p.onStatus) p.onStatus(m.text || m.output || '');
      } else if (m.type === 'run-result') {
        pending = null;
        p.resolve({ ok: m.ok !== false, output: m.output || '' });
      } else if (m.type === 'awaiting-input') {
        pending = null;
        p.resolve({ awaitingInput: true, output: m.output || '' });
      } else if (m.type === 'runtime-error') {
        pending = null;
        p.reject(new Error(m.error || 'Scala runtime error'));
      }
    };
    worker.onerror = function (e) {
      var err = new Error('Scala worker error: ' + (e && e.message ? e.message : String(e)));
      if (readyReject) readyReject(err);
      if (pending) { var p = pending; pending = null; p.reject(err); }
    };
    worker.postMessage({ type: 'init' });
    return worker;
  }

  function stop() {
    if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
    readyPromise = null;
    if (pending) { var p = pending; pending = null; p.reject(new Error('Stopped by user')); }
  }

  function runOnce(code, onStatus) {
    var w = ensureWorker();
    return readyPromise.then(function () {
      return new Promise(function (resolve, reject) {
        pending = { resolve: resolve, reject: reject, onStatus: onStatus };
        w.postMessage({ type: 'run', source: String(code || '') });
      });
    });
  }

  /* Runs a Scala program; if it blocks on StdIn.readLine, waits for a line
     from opts.onInput and resumes the same compiler session. */
  async function runScala(code, opts) {
    opts = opts || {};
    var out = opts.onAttempt || opts.onOutput || function () {};
    var res = await runOnce(code, opts.onStatus);
    for (;;) {
      out(res.output);
      if (!res.awaitingInput) {
        if (res.ok === false) throw new Error('Scala program failed');
        return { ok: true, stdout: res.output, stderr: '', termination: 'exit 0', code: 0 };
      }
      if (!opts.onInput) {
        return { ok: true, stdout: res.output, stderr: '', termination: 'waiting for input', code: null };
      }
      var line = await opts.onInput(res.output);
      var w = ensureWorker();
      res = await new Promise(function (resolve, reject) {
        pending = { resolve: resolve, reject: reject, onStatus: opts.onStatus };
        w.postMessage({ type: 'stdin', line: line === null ? '' : String(line) });
      });
    }
  }

  window.CS_Scala = { runScala: runScala, stop: stop };
})();
