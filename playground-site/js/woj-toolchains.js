/* CODE SQUARED — in-browser compiler toolchains (WASM-OJ + Kotlin/Wasm).
 *
 * WASM-OJ (MIT) ships the REAL compilers as digest-pinned WebAssembly
 * toolchains, executed in Workers by the local engine vendored under
 * vendor/wasm-oj/:
 *
 *   Go         go 1.26.5 (compile + link + full wasip1 standard library)
 *   Rust       rustc 1.91.1-dev + wasm32-wasip1 standard library + wasm-ld
 *   TypeScript  TypeScript-Go 7.0.2 (full check) emitted to JS, run on
 *              QuickJS-ng 0.15.1
 *
 * The toolchain archives are 12–74 MB and are served from /toolchains/ by
 * toolchain-sw.js (downloaded once from jsDelivr/unpkg, then cached).
 *
 * Kotlin is the real Kotlin K2 compiler translated to WebAssembly with
 * GraalVM Web Image (see vendor/kotlin/NOTICE.md); its worker and archives
 * are served from /vendor/kotlin/.
 *
 * Exposed as window.CS_WOJ; loaded before js/runtimes-extra.js. Requires an
 * http(s) origin with cross-origin isolation for the workers (the app adds
 * the headers itself on hosts that do not).
 */
(function () {
  'use strict';

  var TOOLCHAIN_BASE = '/toolchains/';
  var VENDOR_DIR = '/vendor/wasm-oj/dist';

  var RUNTIMES = {
    go: { label: 'Go 1.26.5', entry: 'main.go' },
    rust: { label: 'rustc 1.91.1', entry: 'main.rs' },
    typescript: { label: 'TypeScript 7.0.2', entry: 'main.ts' }
  };

  var enginePromise = null;
  var engineRef = null;

  /* Unique sentinel appended to stdin when the program has not seen EOF.
     WASM-OJ run() is batch-only (no live stdin stream), so we replay the
     program with one more line each time it reads past what was supplied.
     The sentinel lets us detect "program tried to read but stdin was empty"
     from stdout/stderr or from a sentinel-induced failure. */
  var SENTINEL = '__CS_STDIN_EOF_SENTINEL__';

  function setStatus(text) {
    if (window.CS_APP && window.CS_APP.setStatus) window.CS_APP.setStatus(text, 'warn');
  }
  function setProgress(p) {
    if (window.CS_APP && window.CS_APP.setProgress) window.CS_APP.setProgress(p);
  }

  function loadEngine() {
    if (enginePromise) return enginePromise;
    enginePromise = (async function () {
      var browser = await import(VENDOR_DIR + '/index.js');
      var sources = [
        (await import(VENDOR_DIR + '/toolchains/go.js')).browserSource(TOOLCHAIN_BASE),
        (await import(VENDOR_DIR + '/toolchains/rust.js')).browserSource(TOOLCHAIN_BASE),
        (await import(VENDOR_DIR + '/toolchains/javascript.js')).browserSource(TOOLCHAIN_BASE)
      ];
      var engine = await browser.createBrowserEngine({
        toolchains: sources,
        artifactCache: true
      });
      engineRef = engine;
      var off = engine.onProgress(function (ev) {
        if (!ev) return;
        if (ev.phase === 'loading-toolchain') {
          setStatus('Downloading toolchain (' + Math.round((ev.progress || 0) * 100) + '%)…');
          setProgress(ev.progress);
        }
      });
      if (typeof engine.addEventListener === 'function') {
        /* keep the reference for engines that also emit events on dispose */
      }
      engine.__csUnsubscribeProgress = off;
      return engine;
    })();
    enginePromise.catch(function (err) {
      enginePromise = null;
      if (err && err.message) setStatus('Compiler engine failed to load: ' + err.message.slice(0, 200));
    });
    return enginePromise;
  }

  function disposeEngine() {
    if (!engineRef) return;
    try { if (engineRef.__csUnsubscribeProgress) engineRef.__csUnsubscribeProgress(); } catch (e) { /* ignore */ }
    try { engineRef.dispose(); } catch (e2) { /* ignore */ }
    engineRef = null;
    enginePromise = null;
  }

  function formatDiagnostics(diags) {
    if (!diags || !diags.length) return '';
    var lines = [];
    diags.forEach(function (d) {
      if (typeof d === 'string') { lines.push(d); return; }
      var where = '';
      if (typeof d.line === 'number') where = 'line ' + d.line + (typeof d.column === 'number' ? ':' + d.column : '') + ': ';
      var sev = d.severity ? d.severity + ': ' : '';
      var msg = d.message || (typeof d.code === 'string' ? d.code : '');
      var extra = [];
      if (d.code && typeof d.code !== 'string') extra.push('code ' + d.code);
      if (d.file) extra.push(String(d.file));
      lines.push(where + sev + msg + (extra.length ? ' [' + extra.join(', ') + ']' : ''));
    });
    return '\n' + lines.join('\n') + '\n';
  }

  function describeError(err) {
    if (!err) return 'Unknown error';
    var msg = err.message || String(err);
    if (err.code) msg = '[' + err.code + '] ' + msg;
    if (err.stage) msg += ' (stage: ' + err.stage + ')';
    return msg;
  }

  /* Strip a trailing sentinel marker (and everything after it) from text. */
  function stripSentinel(text) {
    var idx = text.indexOf(SENTINEL);
    if (idx < 0) return text;
    return text.slice(0, idx);
  }

  /* Compile one file and run it, returning everything the caller needs. */
  async function compileAndRun(lang, code, opts) {
    opts = opts || {};
    var rt = RUNTIMES[lang];
    if (!rt) throw new Error('No in-browser toolchain registered for ' + lang);
    var out = function (t) { (opts.onOutput || function () {})(t); };
    setStatus('Preparing ' + rt.label + ' toolchain (first run downloads it)…');
    setProgress(null);
    var engine = await loadEngine();
    setProgress(-1);
    setStatus('Compiling with ' + rt.label + '…');

    var files = {};
    files[rt.entry] = String(code == null ? '' : code);
    var build;
    try {
      build = await engine.compile({
        language: lang,
        target: 'wasip1',
        optimization: 'release',
        entry: rt.entry,
        files: files
      });
    } catch (err) {
      throw new Error(describeError(err));
    }

    if (!build || !build.success || !build.artifact) {
      var diag = formatDiagnostics(build && build.diagnostics);
      var err2 = new Error('Compilation failed' + (diag || ''));
      err2.diagnostics = (build && build.diagnostics) || [];
      throw err2;
    }

    if (build.diagnostics && build.diagnostics.length) out(formatDiagnostics(build.diagnostics));

    setStatus('Running…');
    var result;
    try {
      result = await engine.run(build.artifact, {
        args: [],
        stdin: opts.stdin || '',
        env: {}
      });
    } catch (err3) {
      throw new Error(describeError(err3));
    }
    return {
      stdout: result.stdout || '',
      stderr: result.stderr || '',
      termination: result.termination || (typeof result.code === 'number' ? 'exit ' + result.code : ''),
      code: result.code
    };
  }

  /* Interactive (stdin) compile+run with sentinel replay.
     WASM-OJ run() is batch-only (no live stdin), so each attempt re-runs the
     program with every line typed so far plus a unique sentinel. If the
     program reads the sentinel (visible in output/stderr), fails, or the
     source references a stdin API before any input was given, we strip
     output at the sentinel, hand the current text to opts.onAttempt (the app
     replaces the terminal contents, like app.js's replaceOutput mode), and
     wait for the next line via opts.onInput. When nothing indicates a read,
     the program finished on its own. */
  var STDIN_API_RE = /\b(Scan|Scanln|Scanf|readLine|read_line|readln|readline|fgets|getline|stdin|input|cin)\b/i;

  async function compileAndRunInteractive(lang, code, opts) {
    opts = opts || {};
    var lines = [];
    var eof = false;
    var maxAttempts = (opts.maxInputLines || 50) + 5;
    var mayRead = STDIN_API_RE.test(String(code || ''));
    var last = null;
    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      var input = lines.join('\n');
      if (input && input.slice(-1) !== '\n') input += '\n';
      if (!eof) input += SENTINEL + '\n';
      var res = await compileAndRun(lang, code, { stdin: input });
      var sentinelHit = res.stdout.indexOf(SENTINEL) >= 0 || res.stderr.indexOf(SENTINEL) >= 0;
      var failed = typeof res.code === 'number' && res.code !== 0;
      var text = stripSentinel(res.stdout);
      if (res.stderr && res.stderr.indexOf(SENTINEL) < 0) {
        text += (text && text.slice(-1) !== '\n' ? '\n' : '') + res.stderr;
      }
      last = {
        ok: true,
        stdout: text,
        stderr: res.stderr || '',
        termination: res.termination,
        code: res.code
      };
      var wantInput = sentinelHit || (failed && attempt < 2) || (mayRead && attempt === 0 && !lines.length);
      if (opts.onAttempt) opts.onAttempt(text, !wantInput || eof);
      if (eof || !wantInput) break;
      if (attempt === maxAttempts - 1) break;
      if (!opts.onInput) break;
      var line = await opts.onInput(text);
      if (line === null) { eof = true; }
      else lines.push(String(line));
    }
    return last || { ok: true, stdout: '', stderr: '', termination: 'no run', code: null };
  }

  /* ---------------- Kotlin (K2 compiler as WebAssembly) ---------------- */

  var kotlinWorker = null;
  var kotlinReady = null;
  var kotlinSeq = 0;

  function kotlinRequest(operation, text, argument) {
    kotlinReady = kotlinReady || new Promise(function (resolve, reject) {
      kotlinWorker = new Worker('/vendor/kotlin/kotlin-compiler-worker.js');
      kotlinWorker.onerror = function (e) {
        reject(new Error('Kotlin compiler worker failed: ' + (e && e.message ? e.message : 'unknown error')));
      };
      resolve();
    });
    return kotlinReady.then(function () {
      return new Promise(function (resolve, reject) {
        var id = ++kotlinSeq;
        function onMsg(ev) {
          var d = ev.data || {};
          if (d.id !== id) return;
          kotlinWorker.removeEventListener('message', onMsg);
          var answer;
          try { answer = JSON.parse(d.answer); } catch (e) { answer = { error: 'Malformed answer from the Kotlin compiler' }; }
          if (answer && answer.error) reject(new Error(answer.error));
          else resolve(answer);
        }
        kotlinWorker.addEventListener('message', onMsg);
        kotlinWorker.postMessage({ id: id, operation: operation, text: text, argument: argument || '' });
      });
    });
  }

  function kotlinOffsetToLineCol(text, offset) {
    var line = 1, col = 1;
    for (var i = 0; i < offset && i < text.length; i++) {
      if (text[i] === '\n') { line++; col = 1; } else { col++; }
    }
    return line + ':' + col;
  }

  /* Runs the compiled Kotlin/Wasm module exactly like the reference Kotlin
     playground does: blob URLs for main.mjs + its import object, a module
     worker that forwards console output back. */
  function kotlinRunProgram(files, onOutput, timeoutMs) {
    timeoutMs = timeoutMs || 20000;
    var byName = {};
    files.forEach(function (f) { byName[f.name] = f.content; });
    function bytes(name) {
      var b64 = byName[name];
      if (!b64) throw new Error('Missing compiled file: ' + name);
      var bin = atob(b64);
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return u8;
    }
    function text(name) { return new TextDecoder().decode(bytes(name)); }
    var urls = [];
    function blob(content, type) {
      var u = URL.createObjectURL(new Blob([content], { type: type }));
      urls.push(u);
      return u;
    }
    var wasm = blob(bytes('main.wasm'), 'application/wasm');
    var builtins = blob(text('main.js-builtins.mjs'), 'text/javascript');
    var imports = blob(text('main.import-object.mjs').split("'./main.js-builtins.mjs'").join("'" + builtins + "'"), 'text/javascript');
    var main = blob(
      text('main.mjs')
        .split("'./main.import-object.mjs'").join("'" + imports + "'")
        .split("new URL('./main.wasm',import.meta.url).href").join("'" + wasm + "'"),
      'text/javascript'
    );
    var runnerSrc = [
      'for (const level of ["log", "info", "warn", "error", "debug"]) {',
      '  console[level] = (...v) => postMessage({ output: v.map(String).join(" "), level });',
      '}',
      'try { await import(' + JSON.stringify(main) + '); postMessage({ done: true }); }',
      'catch (e) { postMessage({ done: true, error: String((e && e.stack) || e) }); }'
    ].join('\n');
    var runner = blob(runnerSrc, 'text/javascript');

    return new Promise(function (resolve) {
      var w;
      try {
        w = new Worker(runner, { type: 'module' });
      } catch (e) {
        resolve(String(e && e.message ? e.message : e));
        return;
      }
      var finished = false;
      var timer = setTimeout(function () {
        if (finished) return;
        finished = true;
        try { w.terminate(); } catch (e) { /* ignore */ }
        urls.forEach(function (u) { URL.revokeObjectURL(u); });
        resolve('Stopped after ' + Math.round(timeoutMs / 1000) + ' seconds');
      }, timeoutMs);
      w.onmessage = function (ev) {
        var d = ev.data || {};
        if (d.done) {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          try { w.terminate(); } catch (e) { /* ignore */ }
          urls.forEach(function (u) { URL.revokeObjectURL(u); });
          resolve(d.error || null);
          return;
        }
        onOutput(String(d.output || ''), d.level);
      };
      w.onerror = function (e) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        try { w.terminate(); } catch (e2) { /* ignore */ }
        urls.forEach(function (u) { URL.revokeObjectURL(u); });
        resolve((e && e.message) || 'Kotlin program failed to start');
      };
    });
  }

  async function kotlinCompileAndRun(code, opts) {
    opts = opts || {};
    setStatus('Preparing the Kotlin compiler (first run downloads it)…');
    setProgress(null);
    var res = await kotlinRequest('compile', String(code == null ? '' : code));
    setProgress(-1);
    if (res.diagnostics && res.diagnostics.length && opts.onDiagnostic) {
      res.diagnostics.forEach(function (d) { opts.onDiagnostic(d); });
    }
    if (!res.ok) throw new Error('Kotlin compilation failed');
    setStatus('Running Kotlin…');
    var error = await kotlinRunProgram(res.files || [], function (line) {
      (opts.onOutput || function () {})(line + '\n');
    });
    if (error) throw new Error(error);
    return { stdout: '', stderr: '' };
  }

  function stopKotlin() {
    if (kotlinWorker) {
      try { kotlinWorker.terminate(); } catch (e) { /* ignore */ }
      kotlinWorker = null;
      kotlinReady = null;
    }
  }

  window.CS_WOJ = {
    RUNTIMES: RUNTIMES,
    TOOLCHAIN_BASE: TOOLCHAIN_BASE,
    compileAndRun: compileAndRun,
    compileAndRunInteractive: compileAndRunInteractive,
    kotlinCompileAndRun: kotlinCompileAndRun,
    kotlinOffsetToLineCol: kotlinOffsetToLineCol,
    stopKotlin: stopKotlin,
    dispose: disposeEngine
  };
})();
