/* Code Squared — R engine (webR@0.6.1, real R 4.6 compiled to WebAssembly).
 *
 * Loads webR lazily from jsDelivr on first run (~12 MB R.wasm + runtime).
 * webR's ESM entry imports Node's module/url/path built-ins, which do not
 * exist in a browser, so we fetch webr.mjs, rewrite those imports to the
 * same-origin shims in /js/rshim-*.mjs, and import it as a blob URL.
 *
 * Output capture: webR 0.6.1's WebR class exposes evalR/evalRVoid but the
 * captureR helper lives on the Console class, and flushed messages are not
 * reliably attributed to one eval. So we capture inside R instead: a
 * prelude routes stdout/messages through textConnections and returns the
 * combined text from .cs_run(code).
 *
 * Standard input: webR's stdin is a blocking queue, so readline() is
 * shadowed by a version backed by a vector of lines that JS sets before
 * each attempt. If the program consumes every line we replay with one more
 * terminal line (replace semantics); at EOF readline() returns "" like R.
 *
 * Honest limitations: needs Chrome/Edge 137+ (Wasm GC + exceptions + JSPI);
 * only readline() is intercepted; plots are not captured in this tab.
 *
 * Exposed as window.CS_R.
 */
(function () {
  'use strict';

  var WEBR_BASE = 'https://cdn.jsdelivr.net/npm/webr@0.6.1/dist/';
  /* Absolute origin-qualified URLs: the rewritten module is imported from a
     blob: URL, which cannot resolve root-relative specifiers. */
  var SHIM_BASE = (typeof location !== 'undefined' ? location.origin : '') + '/js/';

  var webR = null;
  var webRReady = null;

  function setStatus(text) {
    if (window.CS_APP && window.CS_APP.setStatus) window.CS_APP.setStatus(text, 'warn');
  }
  function setProgress(p) {
    if (window.CS_APP && window.CS_APP.setProgress) window.CS_APP.setProgress(p);
  }

  async function loadWebRModule() {
    var res = await fetch(WEBR_BASE + 'webr.mjs');
    if (!res.ok) throw new Error('Failed to load webr.mjs (HTTP ' + res.status + ')');
    var src = await res.text();
    src = src.replace(/from ['"]module['"]/g, "from '" + SHIM_BASE + "rshim-module.mjs'");
    src = src.replace(/from ['"]url['"]/g, "from '" + SHIM_BASE + "rshim-url.mjs'");
    src = src.replace(/from ['"]path['"]/g, "from '" + SHIM_BASE + "rshim-path.mjs'");
    var url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    try {
      return await import(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* Runs `code` with stdout/messages captured; returns one string. Also
     shadows readline() with the controlled .cs_env version. */
  var PRELUDE = [
    '.cs_env <- new.env(parent = emptyenv())',
    '.cs_env$lines <- character(0)',
    '.cs_env$idx <- 1L',
    '.cs_env$calls <- 0L',
    '.cs_env$old_device <- getOption("device")',
    'readline <- function(prompt = "") {',
    '  cat(prompt)',
    '  .cs_env$calls <- .cs_env$calls + 1L',
    '  if (.cs_env$idx <= length(.cs_env$lines)) {',
    '    v <- .cs_env$lines[.cs_env$idx]',
    '    .cs_env$idx <- .cs_env$idx + 1L',
    '    v',
    '  } else ""',
    '}',
    '.cs_run <- function(code) {',
    '  out <- character(); msg <- character()',
    '  con_out <- textConnection("out", "w", local = TRUE)',
    '  con_msg <- textConnection("msg", "w", local = TRUE)',
    '  graphics.off()',
    '  options(device = function(...) grDevices::png("/tmp/.cs_plot_%03d.png", width = 640, height = 480))',
    '  sink(con_out); sink(con_msg, type = "message")',
    '  on.exit({',
    '    try(grDevices::dev.off(), silent = TRUE)',
    '    try(options(device = .cs_env$old_device), silent = TRUE)',
    '    try(sink(type = "message"), silent = TRUE); try(sink(), silent = TRUE)',
    '  }, add = TRUE)',
    '  tryCatch({',
    '    res <- withVisible(eval(parse(text = code), envir = globalenv()))',
    '    if (res$visible) print(res$value)',
    '  }, error = function(e) cat("Error:", conditionMessage(e), "\\n"))',
    '  sink(type = "message"); sink()',
    '  close(con_out); close(con_msg)',
    '  paste(c(out, msg), collapse = "\\n")',
    '}'
  ].join('\n');

  async function ensureWebR() {
    if (webRReady) return webRReady;
    webRReady = (async function () {
      setStatus('Loading R runtime (first run downloads ~12 MB)…');
      setProgress(null);
      var mod = await loadWebRModule();
      var WebR = mod.WebR;
      if (!WebR) throw new Error('webR did not export a WebR class');
      webR = new WebR({ baseUrl: WEBR_BASE });
      await webR.init();
      await webR.evalRVoid(PRELUDE);
      window.__CS_R_WEBR = webR; // debug handle (harmless)
      setProgress(-1);
      return webR;
    })();
    webRReady.catch(function (err) {
      webRReady = null;
      setStatus('R runtime failed to load: ' + (err && err.message ? err.message : String(err)).slice(0, 200));
    });
    return webRReady;
  }

  function stopR() {
    if (webR) {
      try { webR.close(); } catch (e) { /* ignore */ }
      webR = null;
      webRReady = null;
    }
  }

  function codeUnits(text) {
    var codes = [];
    for (var i = 0; i < text.length; i++) codes.push(text.charCodeAt(i));
    return codes.length ? codes.join(',') : '';
  }

  function toBase64(u8) {
    var bin = '';
    for (var i = 0; i < u8.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  /* Plots drawn during the run are written by the png device to
     /tmp/.cs_plot_NNN.png; hand them to the caller and clean up.
     (webR 0.6.1's FS has no readdir, so the file list comes from R.) */
  async function collectPlots(rt, onImage) {
    var paths;
    try {
      var listed = await rt.evalR('list.files("/tmp", pattern = "^\\\\.cs_plot_.*\\\\.png$", full.names = TRUE, all.files = TRUE)');
      try { paths = await listed.toJs(); } finally { try { await rt.destroy(listed); } catch (e0) { /* ignore */ } }
    } catch (e) {
      return;
    }
    if (!paths) return;
    if (typeof paths === 'string') paths = [paths];
    else if (paths && typeof paths === 'object' && Array.isArray(paths.values)) paths = paths.values;
    for (var i = 0; i < paths.length; i++) {
      var path = String(paths[i]);
      try {
        var bytes = await rt.FS.readFile(path);
        if (bytes && !(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
        if (onImage && bytes && bytes.length) onImage(toBase64(bytes), path.split('/').pop());
      } catch (e2) { /* ignore */ }
      try { await rt.FS.unlink(path); } catch (e3) { /* ignore */ }
    }
  }

  async function setInputLines(rt, lines) {
    var joined = lines.join('\n');
    var codes = codeUnits(joined);
    await rt.evalRVoid(
      '.cs_env$lines <- ' + (codes ? 'strsplit(intToUtf8(c(' + codes + ')), "\\n", fixed = TRUE)[[1]]' : 'character(0)') +
      '; .cs_env$idx <- 1L; .cs_env$calls <- 0L'
    );
  }

  async function readNumber(rt, expr) {
    try {
      return Number(await rt.evalRNumber(expr)) || 0;
    } catch (e) {
      return 0;
    }
  }

  async function runR(code, opts) {
    opts = opts || {};
    var rt = await ensureWebR();
    await rt.evalRVoid('.cs_code <- intToUtf8(c(' + codeUnits(String(code || '')) + '))');

    var lines = opts.stdin ? String(opts.stdin).split(/\r?\n/) : [];
    var eof = false;
    var maxAttempts = (opts.maxInputLines || 50) + 5;
    var last = { ok: true, stdout: '', stderr: '', termination: 'no run', code: null };

    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      await setInputLines(rt, lines);
      var text;
      try {
        text = String(await rt.evalRString('.cs_run(.cs_code)'));
      } catch (err) {
        throw new Error('R error: ' + (err && err.message ? err.message : String(err)));
      }
      last = { ok: true, stdout: text, stderr: '', termination: 'exit 0', code: 0 };
      (opts.onAttempt || opts.onOutput || function () {})(text);
      await collectPlots(rt, opts.onImage);

      var used = await readNumber(rt, '.cs_env$idx - 1L');
      var calls = await readNumber(rt, '.cs_env$calls');
      /* The program asked for more lines than we supplied → wait for input. */
      var wantsMore = calls > used && !eof;
      if (!wantsMore || attempt === maxAttempts - 1) break;
      if (!opts.onInput) break;
      var line = await opts.onInput(text);
      if (line === null) { eof = true; }
      else lines.push(String(line));
    }
    return last;
  }

  window.CS_R = {
    runR: runR,
    stopR: stopR,
    version: function () { return webR ? webR.version : null; },
    versionR: function () { return webR ? webR.versionR : null; }
  };
})();
