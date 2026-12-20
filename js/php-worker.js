/* CODE SQUARED — PHP worker (php-wasm@0.2.0, real PHP 8.4 compiled to WebAssembly).
 *
 * Loads php-wasm lazily from jsDelivr on first run (about 13 MB of Wasm, then
 * cached by the browser). Runs in a module worker so the page stays responsive.
 *
 * The browser build (php8.4-web.mjs) is Emscripten output compiled for a page
 * environment and touches `document` while initializing. A tiny inert DOM shim
 * is installed so it can run inside this worker.
 *
 * Standard input is fed from the terminal; when the program reads past the
 * lines supplied so far we report `eofHit` so app.js can replay with one more
 * line, exactly like its other replay engines.
 *
 * Between runs we call php.refresh() because php-wasm cannot redeclare
 * functions in the same persistent interpreter instance.
 *
 * Exposed to the main thread via postMessage: {type:'run', code, input}.
 * Replies: {type:'stdout', text}, {type:'stderr', text}, {type:'done',
 * ok, eofHit, eofHits}, {type:'error', error, stack}.
 */
'use strict';

var PHP_BASE = 'https://cdn.jsdelivr.net/npm/php-wasm@0.2.0/';

var phpInstance = null;
var phpReady = null;
var eofHits = 0;
var consumed = 0;
var shiftPatched = false;
var ranOnce = false;

/* php-wasm runs code in PHP mode only when it starts with `<?php`. The
   prelude defines STDIN/STDOUT/STDERR so fgets(STDIN) etc. work. */
var CLI_PRELUDE =
  "if (!defined('STDIN')) define('STDIN', fopen('php://stdin', 'r'));\n" +
  "if (!defined('STDOUT')) define('STDOUT', fopen('php://stdout', 'w'));\n" +
  "if (!defined('STDERR')) define('STDERR', fopen('php://stderr', 'w'));\n";

function withCliPrelude(code) {
  var src = String(code == null ? '' : code);
  var m = src.match(/^\s*<\?php\b/i);
  if (m) src = src.slice(m[0].length);
  src = src.replace(/\?>\s*$/, '');
  return '<?php ' + CLI_PRELUDE + '\n' + src;
}

/* php8.4-web.mjs touches `document`/`window` during Emscripten init even
   though the embed SAPI itself doesn't use the DOM. Install an inert shim
   before importing so the worker doesn't blow up. */
function installBrowserShim() {
  if (typeof globalThis.document !== 'undefined') return;
  var noop = function () {};
  var stubEl = {
    style: {},
    addEventListener: noop,
    removeEventListener: noop,
    appendChild: noop,
    querySelector: function () { return null; }
  };
  globalThis.document = {
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    getElementById: function () { return null; },
    createElement: function () { return { style: {}, addEventListener: noop, removeEventListener: noop }; },
    addEventListener: noop,
    removeEventListener: noop,
    body: stubEl,
    documentElement: stubEl,
    head: stubEl,
    currentScript: null,
    fullscreenEnabled: false,
    fullscreenElement: null
  };
  if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;
}

function ensurePhp() {
  if (phpReady) return phpReady;
  phpReady = (async function () {
    installBrowserShim();
    var mod = await import(PHP_BASE + 'PhpWeb.mjs');
    var php = new mod.PhpWeb({ version: '8.4' });
    php.onoutput = function (ev) {
      var text = ev && ev.detail ? String(ev.detail[0] || '') : '';
      if (text) self.postMessage({ type: 'stdout', text: text });
    };
    php.onerror = function (ev) {
      var text = ev && ev.detail ? String(ev.detail[0] || '') : '';
      if (text) self.postMessage({ type: 'stderr', text: text });
    };
    await php.binary;
    phpInstance = php;
    return php;
  })();
  phpReady.catch(function () { phpReady = null; });
  return phpReady;
}

function patchStdin(php) {
  if (shiftPatched) return;
  var stdin = php.buffers && php.buffers.stdin;
  if (!stdin || typeof stdin.shift !== 'function') return;
  var orig = stdin.shift.bind(stdin);
  stdin.shift = function () {
    if (this.length === 0) {
      eofHits++;
      return undefined;
    }
    consumed++;
    return orig();
  };
  shiftPatched = true;
}

self.onmessage = async function (ev) {
  var m = ev.data || {};
  if (m.type !== 'run') return;
  try {
    var php = await ensurePhp();
    patchStdin(php);
    if (ranOnce) await php.refresh();
    ranOnce = true;
    eofHits = 0;
    consumed = 0;
    if (php.buffers) php.buffers.stdin.length = 0;
    if (m.input) php.inputString(String(m.input));
    await php.run(withCliPrelude(m.code));
    php.flush();
    self.postMessage({ type: 'done', ok: true, eofHit: eofHits > 0, eofHits: eofHits, consumed: consumed });
  } catch (err) {
    try { if (phpInstance) phpInstance.flush(); } catch (e2) { /* ignore */ }
    self.postMessage({ type: 'error', error: String(err && err.message ? err.message : err), stack: String(err && err.stack || '') });
  }
};
