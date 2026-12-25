/* Prerendered problem page (/practice/<id>) behavior.
 * - restores a per-problem/per-language draft saved on THIS origin
 * - loads starter/draft code into the same-origin compiler iframe for manual runs
 * - submits source to /api/judge for server-side verification against every
 *   test case; accepted verdicts are recorded by the server and mark the solve.
 */
(function () {
  'use strict';

  var problem = window.__PROBLEM__;
  if (!problem) return;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  var DRAFTS_KEY = 'code_squared_drafts_v1';
  function getDrafts() {
    try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function draftKey(lang) { return problem.id + ':' + lang; }
  function getDraft(lang) { var d = getDrafts(); return typeof d[draftKey(lang)] === 'string' ? d[draftKey(lang)] : null; }
  function saveDraft(lang, code) {
    try {
      var d = getDrafts();
      d[draftKey(lang)] = String(code == null ? '' : code).slice(0, 30000);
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
  var judgeBtn = $('judgeBtn');
  var notesArea = $('notesArea');
  var notesStatus = $('notesStatus');
  var saveNotesBtn = $('saveNotesBtn');
  var mySubmissionsEl = $('mySubmissions');
  var bridge = null;
  var saveTimer = null;
  var notesTimer = null;
  var notesTouched = false;
  var lastCode = '';
  var judgeBusy = false;

  function starter(lang) {
    return (problem.starterCode && (problem.starterCode[lang] || problem.starterCode.python)) || '';
  }

  /* ---------------- personal notes ---------------- */
  function setNotesStatus(text, ok) {
    if (!notesStatus) return;
    notesStatus.textContent = text || '';
    notesStatus.className = 'status ' + (ok ? 'ok' : (text ? '' : ''));
  }
  function localNote() {
    if (!window.CodeSquared) return '';
    var p = CodeSquared.getProgress();
    return (p.notes && typeof p.notes[problem.id] === 'string') ? p.notes[problem.id] : '';
  }
  function pushNote(text) {
    if (!window.CodeSquaredAuth || typeof window.CodeSquaredAuth.api !== 'function') return Promise.resolve(false);
    var payload = {};
    payload[problem.id] = text;
    return window.CodeSquaredAuth.api('/api/progress', {
      method: 'POST', body: { progress: { notes: payload } }
    }).then(function () { return true; }).catch(function () { return false; });
  }
  function saveNotes(manual) {
    notesTouched = true;
    var text = notesArea ? notesArea.value : '';
    if (window.CodeSquared) CodeSquared.setNote(problem.id, text);
    if (notesTimer) { clearTimeout(notesTimer); notesTimer = null; }
    setNotesStatus('Saved in this browser.', true);
    return pushNote(text).then(function (ok) {
      if (ok) setNotesStatus('Saved to your account.', true);
      else if (manual) setNotesStatus('Saved in this browser. Sync to your account failed; try again.', false);
    });
  }

  /* ---------------- submission history ---------------- */
  function fmtWhen(value) {
    if (!value) return '';
    var s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) s = s.replace(' ', 'T') + 'Z';
    var d = new Date(s);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }
  function statusLabel(v) {
    return ({
      accepted: 'Accepted', wrong_answer: 'Wrong answer', compile_error: 'Compilation error',
      runtime_error: 'Runtime error', time_limit: 'Time limit exceeded', attempted: 'Attempted',
      failed: 'Failed', opened_in_compiler: 'Opened in compiler', lesson_read: 'Lesson read', error: 'Error'
    })[v] || (v ? String(v).replace(/_/g, ' ') : 'Submitted');
  }
  function loadMySubmissions() {
    if (!mySubmissionsEl || !window.CodeSquaredAuth || typeof window.CodeSquaredAuth.api !== 'function') return;
    window.CodeSquaredAuth.api('/api/submissions').then(function (data) {
      var list = (data && Array.isArray(data.submissions) ? data.submissions : []).filter(function (s) {
        return s && s.problem_id === problem.id;
      });
      if (!list.length) {
        mySubmissionsEl.innerHTML = '<p class="small muted" style="margin:0">No verified submissions for this problem yet. Submit a solution above to see your verdict here.</p>';
        return;
      }
      var rows = list.slice(0, 10).map(function (s) {
        var raw = s.verdict || s.status || '';
        var ok = raw === 'accepted';
        var tests = (s.passed_tests != null && s.total_tests != null) ? (Number(s.passed_tests) + ' / ' + Number(s.total_tests)) : '—';
        return '<tr><td class="muted">' + esc(fmtWhen(s.created_at)) + '</td>' +
          '<td><span class="pill' + (ok ? ' easy' : '') + '">' + esc(statusLabel(raw)) + '</span></td>' +
          '<td>' + esc(langLabel(s.lang)) + '</td><td>' + esc(tests) + '</td></tr>';
      }).join('');
      mySubmissionsEl.innerHTML = '<div class="table-wrap"><table><thead><tr><th>When</th><th>Verdict</th><th>Language</th><th>Tests passed</th></tr></thead><tbody>' +
        rows + '</tbody></table></div>' +
        (list.length > 10 ? '<p class="small muted" style="margin:8px 0 0">Showing the latest 10. <a class="link" href="/profile#submissions">See all submissions on your profile</a>.</p>' : '');
    }).catch(function () {
      mySubmissionsEl.innerHTML = '<p class="small muted" style="margin:0">Could not load your submissions right now. You can still submit a solution above.</p>';
    });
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
        saveDraft(currentLang, s.code);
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
    lastCode = codeArea.value;
    if (runResults) runResults.innerHTML = '';
    setStatus('');
    loadIntoCompiler();
  }

  /* ---------------- server verification ---------------- */
  function verdictLabel(verdict) {
    return ({
      accepted: 'Accepted',
      wrong_answer: 'Wrong answer',
      compile_error: 'Compilation error',
      runtime_error: 'Runtime error',
      time_limit: 'Time limit exceeded'
    })[verdict] || 'Not accepted';
  }

  function renderJudgeResult(data) {
    var results = Array.isArray(data.results) ? data.results : [];
    var accepted = !!data.accepted;
    var passed = Number(data.passedTests || 0);
    var total = Number(data.totalTests || 0);
    var html = '';

    if (data.verdict === 'compile_error' && data.compileError) {
      html += '<div class="card" style="margin-bottom:8px;padding:12px"><div style="font-weight:600;color:#ff9a9a">Compilation error</div>' +
        '<pre class="code" style="margin-top:8px">' + esc(data.compileError) + '</pre></div>';
    }

    html += results.map(function (r) {
      var ok = !!r.passed;
      var body = '';
      if (!ok && r.verdict !== 'compile_error') {
        var parts = [];
        if (r.verdict === 'wrong_answer') {
          parts.push('Expected:\n' + (r.expected == null ? '(empty)' : String(r.expected)));
          parts.push('Got:\n' + (r.actual == null ? '(empty)' : String(r.actual)));
        }
        if (r.stderr) parts.push('Details:\n' + String(r.stderr));
        if (!parts.length) parts.push(verdictLabel(r.verdict));
        body = '<pre class="code" style="margin-top:8px">' + esc(parts.join('\n\n')) + '</pre>';
      }
      return '<div class="card" style="margin-bottom:8px;padding:12px">' +
        '<div style="font-weight:600;color:' + (ok ? '#8fe0a0' : '#ff9a9a') + '">' +
        (ok ? 'Passed' : 'Failed') + ' · Test ' + esc(r.index) +
        '<span class="small muted" style="font-weight:400"> · ' + esc(verdictLabel(r.verdict)) + '</span></div>' +
        body + '</div>';
    }).join('');

    if (!accepted && data.verdict !== 'compile_error' && data.error) {
      html += '<div class="alert warn" style="margin-top:8px">' + esc(data.error) + '</div>';
    }

    html += '<div class="status ' + (accepted ? 'ok' : 'err') + '" style="margin-top:10px">' +
      esc(verdictLabel(data.verdict)) + ' · ' + passed + ' / ' + total + ' tests passed' +
      (data.runtimeMs ? ' · ' + Number(data.runtimeMs) + ' ms' : '') + '</div>';
    runResults.innerHTML = html;

    if (accepted) {
      setStatus('Accepted. All ' + total + ' tests passed and the solve is recorded.', true);
      if (window.CodeSquared) {
        CodeSquared.markSolved(problem.id, { title: problem.title, difficulty: problem.difficulty });
        CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: 'accepted' });
        if (data.progress) {
          var p = CodeSquared.getProgress();
          p.solved = Object.assign({}, p.solved || {}, data.progress.solved || {});
          p.xp = Number(data.progress.xp || 0);
          p.streak = Number(data.progress.streak || 0);
          p.lastActiveDay = data.progress.lastActiveDay || p.lastActiveDay;
          CodeSquared.saveProgress(p);
        }
      }
      var pill = $('solvedPill');
      if (pill) pill.style.display = '';
    } else {
      setStatus(verdictLabel(data.verdict) + ' · ' + passed + ' / ' + total + ' tests passed. Fix the failing tests and submit again.');
      if (window.CodeSquared) {
        CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: data.verdict || 'wrong_answer' });
      }
    }
    loadMySubmissions();
  }

  async function submitSolution() {
    if (judgeBusy) return;
    var code = lastCode || codeArea.value || '';
    if (!codeArea.value.trim() && !code.trim()) {
      setStatus('Write some code before submitting.');
      return;
    }
    if (!codeArea.value.trim()) code = lastCode;
    var auth = window.CodeSquaredAuth;
    if (!auth || typeof auth.api !== 'function') {
      setStatus('Sign in to submit your solution for verification.');
      return;
    }
    judgeBusy = true;
    if (judgeBtn) { judgeBtn.disabled = true; judgeBtn.textContent = 'Running tests...'; }
    setStatus('Running all tests on the verification service...');
    runResults.innerHTML = '<p class="small muted" style="margin:0">Executing your solution against every test case...</p>';
    try {
      var data = await auth.api('/api/judge', {
        method: 'POST',
        body: { problemId: problem.id, lang: currentLang, code: code }
      });
      renderJudgeResult(data);
    } catch (err) {
      var message = err && err.message ? err.message : 'Could not verify the submission.';
      setStatus(message);
      runResults.innerHTML = '<div class="alert warn">' + esc(message) + '</div>';
    } finally {
      judgeBusy = false;
      if (judgeBtn) { judgeBtn.disabled = false; judgeBtn.textContent = 'Submit solution'; }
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
    lastCode = codeArea.value;
    codeArea.addEventListener('input', function () {
      lastCode = codeArea.value;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { saveDraft(currentLang, codeArea.value); }, 400);
    });
  }
  var loadBtn = $('loadCompiler'); if (loadBtn) loadBtn.addEventListener('click', loadIntoCompiler);
  if (judgeBtn) judgeBtn.addEventListener('click', submitSolution);

  var bookmarkBtn = $('bookmarkBtn');
  if (bookmarkBtn) bookmarkBtn.addEventListener('click', function () {
    if (!window.CodeSquared) return;
    var on = CodeSquared.toggleBookmark(problem.id);
    this.textContent = on ? 'Saved' : 'Save';
    var pill = $('savedPill'); if (pill) pill.style.display = on ? '' : 'none';
  });

  if (notesArea) {
    notesArea.value = localNote();
    notesArea.addEventListener('input', function () {
      notesTouched = true;
      if (notesTimer) clearTimeout(notesTimer);
      setNotesStatus('Saving…');
      notesTimer = setTimeout(function () { saveNotes(false); }, 700);
    });
  }
  if (saveNotesBtn) saveNotesBtn.addEventListener('click', function () { saveNotes(true); });

  if (window.CodeSquared) {
    if (CodeSquared.isSolved(problem.id)) { var sp = $('solvedPill'); if (sp) sp.style.display = ''; }
    if (CodeSquared.isBookmarked(problem.id)) {
      var bp = $('savedPill'); if (bp) bp.style.display = '';
      if (bookmarkBtn) bookmarkBtn.textContent = 'Saved';
    }
  }

  // Merge verified account progress (solves, bookmarks, notes) so this page
  // matches progress saved on other devices.
  if (window.CodeSquaredAuth && typeof window.CodeSquaredAuth.api === 'function' && window.CodeSquared) {
    window.CodeSquaredAuth.api('/api/progress').then(function (data) {
      var sp = data && data.progress;
      if (!sp) return;
      // Never let a slow initial account fetch overwrite notes the learner has
      // already edited or saved on this page (including clearing a note).
      if (notesTouched) {
        var localNotes = CodeSquared.getProgress().notes || {};
        sp = Object.assign({}, sp, { notes: localNotes });
      }
      CodeSquared.mergeAccountProgress(sp);
      if (CodeSquared.isSolved(problem.id)) { var pill = $('solvedPill'); if (pill) pill.style.display = ''; }
      if (CodeSquared.isBookmarked(problem.id)) {
        var saved = $('savedPill'); if (saved) saved.style.display = '';
        if (bookmarkBtn) bookmarkBtn.textContent = 'Saved';
      }
      if (notesArea && !notesTouched) {
        var local = notesArea.value || '';
        var serverNote = (sp.notes && typeof sp.notes[problem.id] === 'string') ? sp.notes[problem.id] : '';
        if (!local.trim() && serverNote) { notesArea.value = serverNote; setNotesStatus('Loaded from your account.', true); }
        else if (local.trim() && !serverNote) { pushNote(local).then(function (ok) { if (ok) setNotesStatus('Saved to your account.', true); }); }
      }
    }).catch(function () { /* local notes and progress still work */ });
  }

  loadMySubmissions();
  loadIntoCompiler();
})();
