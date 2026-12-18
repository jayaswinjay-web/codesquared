/* Prerendered problem page (/practice/<id>) behaviour.
 * - restores a per-problem/per-language draft saved on THIS origin
 * - loads starter/draft code into the same-origin compiler iframe via postMessage
 * - shows run results back on the main page
 * - sample test checking: every test case is executed in the embedded compiler
 *   (any supported language) and pass/fail is shown per test
 */
(function () {
  'use strict';

  var problem = window.__PROBLEM__;
  if (!problem) return;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function normalize(s) { return String(s == null ? '' : s).replace(/\r\n/g, '\n').trimEnd(); }

  var DRAFTS_KEY = 'code_squared_drafts_v1';
  function getDrafts() {
    try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function draftKey(lang) { return problem.id + ':' + lang; }
  function getDraft(lang) { var d = getDrafts(); return typeof d[draftKey(lang)] === 'string' ? d[draftKey(lang)] : null; }
  function saveDraft(lang, code) {
    try {
      var d = getDrafts();
      d[draftKey(lang)] = String(code == null ? '' : code).slice(0, 60000);
      localStorage.setItem(DRAFTS_KEY, JSON.stringify(d));
    } catch (_) {}
  }

  function playgroundLang(l) { return l === 'javascript' ? 'node' : l; }
  function langLabel(l) {
    return ({ python: 'Python', javascript: 'Node.js', c: 'C', cpp: 'C++', java: 'Java', csharp: 'C#', node: 'Node.js', react: 'React', jts: 'JTS GO' })[l] || l;
  }

  var langs = problem.supportedLanguages && problem.supportedLanguages.length ? problem.supportedLanguages : ['python'];
  var preferred = new URLSearchParams(location.search).get('lang') || '';
  if (preferred === 'node') preferred = 'javascript';
  var currentLang = (preferred && langs.indexOf(preferred) !== -1) ? preferred : langs[0];

  var langSel = $('langSel');
  var codeArea = $('codeArea');
  var frame = $('compilerFrame');
  var runStatus = $('runStatus');
  var runResults = $('runResults');
  var bridge = null;
  var saveTimer = null;

  function starter(lang) {
    return (problem.starterCode && (problem.starterCode[lang] || problem.starterCode.python)) || '';
  }

  function setStatus(text, ok) {
    if (!runStatus) return;
    runStatus.textContent = text || '';
    runStatus.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function initialCode(lang) {
    var d = getDraft(lang);
    return d !== null ? d : starter(lang);
  }

  function ensureBridge() {
    if (bridge || !window.CSCompilerBridge) return;
    bridge = CSCompilerBridge.attach(frame, {
      origin: location.origin,
      onReady: function () {
        bridge.loadCode({ lang: playgroundLang(currentLang), code: codeArea.value, problemId: problem.id, title: problem.title });
      },
      onLoaded: function () { setStatus('Code loaded in the compiler.', true); },
      onResult: function (r) {
        setStatus(r.status || 'Run finished.', true);
        if (runResults && r.stdout) {
          runResults.innerHTML = '<div class="small muted" style="margin-bottom:6px">Compiler output</div><pre class="code">' + esc(r.stdout) + '</pre>';
        }
      },
      onState: function (s) {
        // Drafts typed inside the iframe are saved on the main-site origin too.
        if (!s || typeof s.code !== 'string') return;
        lastCode = s.code;
        var lang = currentLang;
        saveDraft(lang, s.code);
        if (codeArea && codeArea.value !== s.code) codeArea.value = s.code;
      }
    });
  }

  function loadIntoCompiler() {
    ensureBridge();
    if (!bridge) { setStatus('Compiler bridge is unavailable. Open the playground in a new tab.'); return; }
    if (bridge.isReady()) {
      bridge.loadCode({ lang: playgroundLang(currentLang), code: codeArea.value, problemId: problem.id, title: problem.title });
    } else {
      frame.src = '/playground?lang=' + encodeURIComponent(playgroundLang(currentLang)) + '&only=1&embed=1';
    }
    if (window.CodeSquared) CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: 'opened_in_compiler' });
  }

  function refreshLang() {
    currentLang = langSel.value;
    codeArea.value = initialCode(currentLang);
    if (runResults) runResults.innerHTML = '';
    setStatus('');
    loadIntoCompiler();
  }

  /* ---------------- sample tests: run every case in the compiler ---------------- */
  var lastCode = '';
  var sampleBusy = false;

  function normalizeOut(s) { return String(s == null ? '' : s).replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim(); }
  function testInputLines(test) {
    var raw = String((test && test.input) || '');
    if (raw === '') return [];
    return raw.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  }

  function withTimeout(promise, ms, label) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) { setTimeout(function () { reject(new Error(label || 'Timed out')); }, ms); })
    ]);
  }

  /* Run one test case: drive stdin automatically and wait for the run result. */
  function runOneTest(bridgeApi, test) {
    return new Promise(function (resolve) {
      var lines = testInputLines(test);
      var idx = 0;
      var done = false;
      var inputWaitActive = false;
      var driveTimer = null;
      var finishResolver = null;

      function finish(result) {
        if (done) return;
        done = true;
        if (driveTimer) clearInterval(driveTimer);
        bridgeApi.onInputWait = null;
        bridgeApi.onResult = null;
        resolve(result);
      }

      function driveInput() {
        if (idx < lines.length) {
          bridgeApi.stdin(lines[idx]);
          idx += 1;
        } else {
          bridgeApi.stdinEof();
        }
      }

      bridgeApi.onInputWait = function () {
        inputWaitActive = true;
        driveInput();
      };
      bridgeApi.onResult = function (r) {
        finish({ stdout: r && typeof r.stdout === 'string' ? r.stdout : '', status: r && r.status ? String(r.status) : '', err: '' });
      };

      bridgeApi.run(problem.id);

      // The child also announces input-wait; this poll covers both paths.
      driveTimer = setInterval(function () {
        if (done) return;
        if (inputWaitActive) { inputWaitActive = false; driveInput(); }
      }, 200);

      withTimeout(new Promise(function (res) { finishResolver = res; }), 90000, 'Test timed out (90s)')
        .then(function () { finish({ stdout: '', status: '', err: 'Timed out after 90s' }); })
        .catch(function (err) { finish({ stdout: '', status: '', err: String(err && err.message ? err.message : err) }); });

      void finishResolver;
    });
  }

  function verdictRow(i, test, res) {
    var expected = normalizeOut(test.output || '');
    var got = normalizeOut(res.stdout || '');
    var ok = !res.err && expected === got;
    return { i: i + 1, ok: ok, expected: test.output || '', got: res.stdout || '', err: res.err || res.status || '' };
  }

  function renderResults(results) {
    var passed = results.filter(function (r) { return r.ok; }).length;
    var allOk = results.length > 0 && passed === results.length;
    runResults.innerHTML = results.map(function (r) {
      return '<div class="card" style="margin-bottom:8px;padding:12px">' +
        '<div style="font-weight:600;color:' + (r.ok ? '#8fe0a0' : '#ff9a9a') + '">' +
        (r.ok ? 'Passed' : 'Failed') + ' · Test ' + r.i + ' <span class="small muted" style="font-weight:400">(local sample)</span></div>' +
        (!r.ok ? '<pre class="code" style="margin-top:8px">Expected:\n' + esc(r.expected) + '\n\nGot:\n' + esc(r.got) + (r.err ? '\n\nError:\n' + esc(r.err) : '') + '</pre>' : '') +
        '</div>';
    }).join('') +
    '<div class="status ' + (allOk ? 'ok' : 'err') + '" style="margin-top:10px">' + passed + ' / ' + results.length +
    ' sample tests passed (checked in your browser, sample cases only).</div>';

    if (window.CodeSquared) {
      CodeSquared.addSubmission({
        problemId: problem.id, title: problem.title, lang: currentLang,
        action: allOk ? 'sample_tests_passed' : 'sample_tests_failed'
      });
    }
    return allOk;
  }

  async function runSampleTests() {
    if (sampleBusy) return;
    var btn = $('checkSamplesBtn');
    var code = lastCode || codeArea.value || '';
    if (!code.trim()) { setStatus('Write some code first, then check it against the sample tests.'); return; }
    var tests = problem.tests || [];
    if (!tests.length) { setStatus('This problem has no sample tests yet.'); return; }
    if (!bridge || !bridge.run) {
      setStatus('The compiler is still loading. Try again in a moment, or use Run inside the compiler above.');
      return;
    }

    sampleBusy = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
    try {
      // Load the latest code into the compiler first.
      bridge.loadCode({ lang: playgroundLang(currentLang), code: code, problemId: problem.id, title: problem.title });
      await withTimeout(new Promise(function (resolve) {
        var t = setTimeout(resolve, 2500);
        var check = setInterval(function () {
          if (bridge.isReady()) { clearInterval(check); clearTimeout(t); resolve(); }
        }, 100);
      }), 4000, 'loading');

      var results = [];
      for (var i = 0; i < tests.length; i++) {
        setStatus('Checking test ' + (i + 1) + ' of ' + tests.length + '…');
        runResults.innerHTML = '<p class="small muted" style="margin:0">Running sample tests in your browser… ' + (i + 1) + '/' + tests.length + '</p>';
        var res = await withTimeout(runOneTest(bridge, tests[i]), 120000, 'Test ' + (i + 1) + ' timed out');
        results.push(verdictRow(i, tests[i], res));
      }

      var allOk = renderResults(results);
      if (allOk) {
        setStatus('All ' + tests.length + ' sample tests passed. Mark this problem as solved (self) to record it.', true);
        var solvedBtnEl = $('markSolved');
        if (solvedBtnEl) solvedBtnEl.classList.add('primary');
      } else {
        setStatus('Some sample tests did not pass yet. Compare the expected output and try again.');
      }
    } catch (err) {
      setStatus('Sample check stopped: ' + String(err && err.message ? err.message : err));
      runResults.innerHTML = '';
    } finally {
      sampleBusy = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Check sample tests'; }
    }
  }

  /* ---------------- wiring ---------------- */
  if (langSel) {
    langSel.innerHTML = langs.map(function (l) {
      return '<option value="' + esc(l) + '"' + (l === currentLang ? ' selected' : '') + '>' + esc(langLabel(l)) + '</option>';
    }).join('');
    langSel.addEventListener('change', refreshLang);
  }
  if (codeArea) {
    codeArea.value = initialCode(currentLang);
    codeArea.addEventListener('input', function () {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { saveDraft(currentLang, codeArea.value); }, 400);
    });
  }
  var loadBtn = $('loadCompiler'); if (loadBtn) loadBtn.addEventListener('click', loadIntoCompiler);
  var samplesBtn = $('checkSamplesBtn'); if (samplesBtn) samplesBtn.addEventListener('click', runSampleTests);
  var solvedBtn = $('markSolved');
  if (solvedBtn) solvedBtn.addEventListener('click', function () {
    if (window.CodeSquared) {
      CodeSquared.markSolved(problem.id, { title: problem.title, difficulty: problem.difficulty });
      CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: 'marked_solved' });
    }
    var pill = $('solvedPill'); if (pill) pill.style.display = '';
    this.textContent = 'Marked solved (self)';
  });
  var bookmarkBtn = $('bookmarkBtn');
  if (bookmarkBtn) bookmarkBtn.addEventListener('click', function () {
    if (!window.CodeSquared) return;
    var on = CodeSquared.toggleBookmark(problem.id);
    this.textContent = on ? 'Saved' : 'Save';
    var pill = $('savedPill'); if (pill) pill.style.display = on ? '' : 'none';
  });

  if (window.CodeSquared) {
    if (CodeSquared.isSolved(problem.id)) { var sp = $('solvedPill'); if (sp) sp.style.display = ''; }
    if (CodeSquared.isBookmarked(problem.id)) {
      var bp = $('savedPill'); if (bp) bp.style.display = '';
      if (bookmarkBtn) bookmarkBtn.textContent = 'Saved';
    }
  }

  loadIntoCompiler();
})();
