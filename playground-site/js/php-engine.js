/* Code Squared — PHP engine wrapper (php-wasm, real PHP 8.4).
 *
 * Drives js/php-worker.js with replay stdin handling (batch-only stdin:
 * each attempt runs with all lines typed so far; when the program reads past
 * EOF the worker reports eofHit, we ask the terminal for the next line and
 * replay). Because each attempt re-runs the program, output is shown with
 * replace semantics (like app.js's replaceOutput mode): the terminal always
 * shows the complete output of the latest attempt.
 *
 * Exposed as window.CS_PHP with runPhp(code, opts) and stop().
 */
(function () {
  'use strict';

  var worker = null;
  var pending = null;

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker('/js/php-worker.js?v=2', { type: 'module' });
    worker.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.type === 'stdout' || m.type === 'stderr') {
        if (pending) pending.onOutput(m.text);
      } else if (m.type === 'done') {
        if (pending) {
          var p = pending;
          pending = null;
          p.resolve({ ok: true, eofHit: m.eofHit, eofHits: m.eofHits, consumed: m.consumed });
        }
      } else if (m.type === 'error') {
        if (pending) {
          var p2 = pending;
          pending = null;
          p2.reject(new Error(m.error + (m.stack ? '\n' + m.stack.slice(0, 800) : '')));
        }
      }
    };
    worker.onerror = function (e) {
      var err = new Error('PHP worker error: ' + (e && e.message ? e.message : String(e)));
      if (pending) { var p = pending; pending = null; p.reject(err); }
    };
    return worker;
  }

  function stop() {
    if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
    if (pending) { var p = pending; pending = null; p.reject(new Error('Stopped by user')); }
  }

  async function runPhp(code, opts) {
    opts = opts || {};
    var w = ensureWorker();
    var lines = [];
    var eof = false;
    var maxAttempts = (opts.maxInputLines || 50) + 5;
    var last = { ok: true, stdout: '', stderr: '', termination: 'no run', code: null };

    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      var input = lines.join('\n');
      if (input && input.slice(-1) !== '\n') input += '\n';
      var attemptText = '';

      var result = await new Promise(function (resolve, reject) {
        var local = {
          resolve: resolve,
          reject: reject,
          onOutput: function (chunk) { attemptText += String(chunk || ''); }
        };
        pending = local;
        var timer = setTimeout(function () {
          if (pending === local) { pending = null; local.reject(new Error('PHP timed out')); }
        }, 110000);
        var done = local.resolve;
        local.resolve = function (v) { clearTimeout(timer); done(v); };
        var fail = local.reject;
        local.reject = function (e) { clearTimeout(timer); fail(e); };
        w.postMessage({ type: 'run', code: String(code || ''), input: input });
      });

      last = { ok: true, stdout: attemptText, stderr: '', termination: 'exit 0', code: 0 };
      (opts.onAttempt || opts.onOutput || function () {})(attemptText);

      /* stdio reads in chunks: each chunk read ends with exactly one empty
         shift. Two or more empty hits (or one when nothing was consumed)
         mean the program asked for input we did not supply. */
      var wantsMore = result.eofHits >= 2 || (result.eofHits === 1 && !result.consumed);
      if (!wantsMore || eof) break;
      if (attempt === maxAttempts - 1) break;
      if (!opts.onInput) break;
      var line = await opts.onInput(attemptText);
      if (line === null) { eof = true; }
      else lines.push(String(line));
    }
    return last;
  }

  window.CS_PHP = { runPhp: runPhp, stop: stop };
})();
