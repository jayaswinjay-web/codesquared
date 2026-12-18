/* Prerendered problem page (/practice/<id>) behaviour.
 * - restores a per-problem/per-language draft saved on THIS origin
 * - loads starter/draft code into the same-origin compiler iframe via postMessage
 * - shows run results back on the main page
 * - optional in-browser JavaScript sample tests (self-checked, not hidden judging)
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

  /* ---------------- JavaScript sample tests (self-checked) ---------------- */
  function runJsOnce(code, input) {
    return new Promise(function (resolve) {
      var workerCode = "self.console={log:function(){self.__out.push(Array.from(arguments).join(' '));},error:function(){self.__out.push(Array.from(arguments).join(' '));}};self.__out=[];const fs={readFileSync:function(p){if(p===0||p==='/dev/stdin') return self.__input; return '';}};const process={stdin:{},stdout:{write:(s)=>self.__out.push(String(s))},env:{}};self.onmessage=async function(e){self.__input=e.data.input||'';try{const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;const fn=new AsyncFunction('fs','process','input','__input', e.data.code + \"\\n; if (typeof main==='function') { return await main(); }\"); const r=fn(fs,process,self.__input,self.__input); await r; self.postMessage({stdout:self.__out.join('\\n')+(self.__out.length?'\\n':''),err:''});}catch(err){self.postMessage({stdout:self.__out.join('\\n')+(self.__out.length?'\\n':''),err:String(err&&err.message||err)});}};";
      var w = new Worker(URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' })));
      var done = false;
      var timer = setTimeout(function () { if (done) return; done = true; try { w.terminate(); } catch (e) {} resolve({ stdout: '', err: 'Time limit exceeded (2s)' }); }, 2000);
      w.onmessage = function (e) { if (done) return; done = true; clearTimeout(timer); try { w.terminate(); } catch (_) {} resolve(e.data || { stdout: '', err: '' }); };
      w.onerror = function (e) { if (done) return; done = true; clearTimeout(timer); try { w.terminate(); } catch (_) {} resolve({ stdout: '', err: String(e.message || e) }); };
      w.postMessage({ code: code, input: input });
    });
  }

  async function runSamples() {
    if (currentLang !== 'javascript') {
      setStatus('In-browser sample tests run for Node.js here. For ' + langLabel(currentLang) + ', use the embedded compiler and compare with the sample tests.');
      return;
    }
    var tests = (problem.tests || []).slice(0, 3);
    if (!tests.length) { setStatus('No sample tests for this problem.'); return; }
    setStatus('Running sample tests…');
    var results = [];
    for (var i = 0; i < tests.length; i++) {
      var out = await runJsOnce(codeArea.value, tests[i].input || '');
      results.push({ i: i + 1, ok: normalize(out.stdout) === normalize(tests[i].output || ''), expected: tests[i].output || '', got: out.stdout || '', err: out.err || '' });
    }
    var passed = results.filter(function (r) { return r.ok; }).length;
    setStatus(passed + '/' + results.length + ' sample tests passed (self-checked).', passed === results.length);
    runResults.innerHTML = results.map(function (r) {
      return '<div class="card" style="margin-bottom:8px;padding:12px"><div style="font-weight:600;color:' + (r.ok ? '#8fe0a0' : '#ff9a9a') + '">' + (r.ok ? 'Passed' : 'Failed') + ' Test ' + r.i + '</div>' +
        (!r.ok ? '<pre class="code" style="margin-top:8px">Expected:\n' + esc(r.expected) + '\n\nGot:\n' + esc(r.got) + (r.err ? '\n\nError:\n' + esc(r.err) : '') + '</pre>' : '') + '</div>';
    }).join('');
    if (window.CodeSquared) {
      CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: passed === results.length ? 'sample_tests_passed' : 'sample_tests_failed' });
      if (passed === results.length && results.length > 0) {
        CodeSquared.markSolved(problem.id, { title: problem.title, difficulty: problem.difficulty });
        var pill = $('solvedPill'); if (pill) pill.style.display = '';
      }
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
  var samplesBtn = $('runSamples'); if (samplesBtn) samplesBtn.addEventListener('click', runSamples);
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
