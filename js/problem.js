(function () {
  var root = document.getElementById('problemRoot');
  function esc(s) { return CodeSquared.escapeHtml(s == null ? '' : String(s)); }
  function rich(s) {
    return esc(s).replace(/`([^`\n]+)`/g, function (_, code) { return '<code class="inline">' + code + '</code>'; });
  }
  function getId() { return new URLSearchParams(location.search).get('id') || ''; }
  function langLabel(l) { return ({ python:'Python', javascript:'Node.js', c:'C', cpp:'C++', java:'Java', csharp:'C#', node:'Node.js', react:'React', jts:'JTS GO' })[l] || l; }
  function playgroundLang(l) { return l === 'javascript' ? 'node' : l; }
  function verdictLabel(v) {
    return ({ accepted:'Accepted', wrong_answer:'Wrong answer', compile_error:'Compilation error', runtime_error:'Runtime error', time_limit:'Time limit exceeded' })[v] || 'Not accepted';
  }

  function render(problem) {
    var langs = problem.supportedLanguages || ['python'];
    var preferred = new URLSearchParams(location.search).get('lang');
    if (preferred === 'node') preferred = 'javascript';
    var currentLang = (preferred && langs.indexOf(preferred) !== -1) ? preferred : langs[0];
    var solved = CodeSquared.isSolved(problem.id);
    var bookmarked = CodeSquared.isBookmarked(problem.id);

    root.innerHTML =
      '<section class="page-hero" style="padding-top:10px">' +
        '<p class="small muted"><a href="/practice" style="color:#9ec1ff;text-decoration:none">&larr; Back to Practice</a></p>' +
        '<h1>' + esc(problem.title) + '</h1>' +
        '<div class="meta">' +
          '<span class="pill ' + esc(problem.difficulty.toLowerCase()) + '">' + esc(problem.difficulty) + '</span>' +
          (problem.topics||[]).map(function(t){return '<span class="pill">'+esc(t)+'</span>';}).join('') +
          '<span class="pill" id="solvedPill" style="' + (solved?'':'display:none') + '">Solved</span>' +
          '<span class="pill" id="savedPill" style="' + (bookmarked?'':'display:none') + '">Saved</span>' +
        '</div>' +
      '</section>' +
      '<div class="split">' +
        '<div class="panel">' +
          '<div class="panel-head"><h2>Problem</h2><button class="btn" id="bookmarkBtn" type="button">' + (bookmarked ? 'Saved' : 'Save') + '</button></div>' +
          '<div class="panel-body problem-desc">' +
            '<p>' + rich(problem.statement) + '</p>' +
            '<h3>Input format</h3><p>' + rich(problem.inputFormat || '') + '</p>' +
            '<h3>Output format</h3><p>' + rich(problem.outputFormat || '') + '</p>' +
            '<h3>Constraints</h3><ul>' + (problem.constraints||[]).map(function(c){return '<li>'+rich(c)+'</li>';}).join('') + '</ul>' +
            '<h3>Examples</h3>' + (problem.examples||[]).map(function(ex,i){
              return '<div style="margin-bottom:12px"><div class="small muted">Example ' + (i+1) + '</div><pre class="code">Input:\n' + esc(ex.input || '(none)') + '\n\nOutput:\n' + esc(ex.output || '') + '</pre></div>';
            }).join('') +
            '<h3>Tests</h3>' +
            '<div id="tests"></div>' +
          '</div>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="panel-head"><h2>Compiler</h2><div class="btn-row" style="margin:0">' +
            '<select id="langSel" aria-label="Language">' + langs.map(function(l){ return '<option value="'+esc(l)+'"'+(l===currentLang?' selected':'')+'>'+esc(langLabel(l))+'</option>'; }).join('') + '</select>' +
            '<button class="btn" id="loadCompiler" type="button">Load in compiler</button>' +
            '<button class="btn primary" id="judgeBtn" type="button">Submit solution</button>' +
          '</div></div>' +
          '<div class="panel-body" style="padding:0">' +
            '<div style="padding:12px 16px;border-bottom:1px solid var(--border)" class="small muted">Drafts stay in this browser. Submitting runs every test case on the verification service and records accepted solves on your account.</div>' +
            '<textarea id="codeArea" spellcheck="false" aria-label="Starter code" style="width:100%;min-height:180px;background:#10151d;color:#dce5f2;border:0;border-bottom:1px solid var(--border);padding:14px;font:13px/1.7 IBM Plex Mono,ui-monospace,monospace;resize:vertical;display:block"></textarea>' +
            '<iframe id="compilerFrame" title="CODE SQUARED compiler" src="/playground?lang=' + encodeURIComponent(playgroundLang(currentLang)) + '&embed=1" style="width:100%;min-height:620px;border:0;display:block;background:#161a22"></iframe>' +
            '<div style="padding:12px 16px;border-top:1px solid var(--border)">' +
              '<div id="runStatus" class="status" role="status" aria-live="polite"></div><div id="runResults" style="margin-top:10px"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var langSel = document.getElementById('langSel');
    var testsEl = document.getElementById('tests');
    var runStatus = document.getElementById('runStatus');
    var runResults = document.getElementById('runResults');
    var frame = document.getElementById('compilerFrame');
    var codeArea = document.getElementById('codeArea');
    var judgeBtn = document.getElementById('judgeBtn');

    function currentStarter() { return (problem.starterCode && (problem.starterCode[currentLang] || '')) || '// Starter code not available for this language yet.'; }
    function loadIntoCompiler() {
      var code = codeArea.value || currentStarter();
      try { localStorage.setItem('code_squared_problem_handoff', JSON.stringify({ lang: playgroundLang(currentLang), code: code, problemId: problem.id, problemTitle: problem.title })); } catch (e) {}
      frame.src = '/playground?lang=' + encodeURIComponent(playgroundLang(currentLang)) + '&only=1&embed=1';
      CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: 'opened_in_compiler' });
    }

    function refresh() {
      currentLang = langSel.value;
      codeArea.value = currentStarter();
      runStatus.textContent='';
      runStatus.className='status';
      runResults.innerHTML='';
      loadIntoCompiler();
    }
    langSel.addEventListener('change', refresh);
    testsEl.innerHTML = (problem.tests||[]).map(function(t,i){
      return '<div style="margin-bottom:10px"><div class="small muted">Test ' + (i+1) + '</div><pre class="code">Input:\n' + esc(t.input || '(none)') + '\nExpected output:\n' + esc(t.output || '') + '</pre></div>';
    }).join('') || '<p class="small muted">No tests configured.</p>';

    document.getElementById('loadCompiler').addEventListener('click', loadIntoCompiler);

    judgeBtn.addEventListener('click', async function () {
      var code = codeArea.value || '';
      if (!code.trim()) { runStatus.className='status err'; runStatus.textContent='Write some code before submitting.'; return; }
      if (!window.CodeSquaredAuth || typeof window.CodeSquaredAuth.api !== 'function') {
        runStatus.className='status err'; runStatus.textContent='Sign in to submit your solution for verification.'; return;
      }
      judgeBtn.disabled = true; judgeBtn.textContent = 'Running tests...';
      runStatus.className='status'; runStatus.textContent='Running all tests on the verification service...';
      runResults.innerHTML = '<p class="small muted" style="margin:0">Executing your solution against every test case...</p>';
      try {
        var data = await window.CodeSquaredAuth.api('/api/judge', {
          method: 'POST',
          body: { problemId: problem.id, lang: langSel.value, code: code }
        });
        var results = Array.isArray(data.results) ? data.results : [];
        var html = '';
        if (data.verdict === 'compile_error' && data.compileError) {
          html += '<div class="card" style="margin-bottom:8px;padding:12px"><div style="font-weight:600;color:#ff9a9a">Compilation error</div><pre class="code" style="margin-top:8px">' + esc(data.compileError) + '</pre></div>';
        }
        html += results.map(function(r){
          var ok = !!r.passed;
          var detail = '';
          if (!ok && r.verdict !== 'compile_error') {
            var parts = [];
            if (r.verdict === 'wrong_answer') {
              parts.push('Expected:\n' + (r.expected == null ? '(empty)' : String(r.expected)));
              parts.push('Got:\n' + (r.actual == null ? '(empty)' : String(r.actual)));
            }
            if (r.stderr) parts.push('Details:\n' + String(r.stderr));
            if (!parts.length) parts.push(verdictLabel(r.verdict));
            detail = '<pre class="code" style="margin-top:8px">' + esc(parts.join('\n\n')) + '</pre>';
          }
          return '<div class="card" style="margin-bottom:8px;padding:12px"><div style="font-weight:600;color:'+(ok?'#8fe0a0':'#ff9a9a')+'">' + (ok?'Passed':'Failed') + ' · Test ' + esc(r.index) + '<span class="small muted" style="font-weight:400"> · ' + esc(verdictLabel(r.verdict)) + '</span></div>' + detail + '</div>';
        }).join('');
        if (!data.accepted && data.verdict !== 'compile_error' && data.error) {
          html += '<div class="alert warn" style="margin-top:8px">' + esc(data.error) + '</div>';
        }
        html += '<div class="status ' + (data.accepted ? 'ok' : 'err') + '" style="margin-top:10px">' + esc(verdictLabel(data.verdict)) + ' · ' + Number(data.passedTests || 0) + ' / ' + Number(data.totalTests || 0) + ' tests passed' + (data.runtimeMs ? ' · ' + Number(data.runtimeMs) + ' ms' : '') + '</div>';
        runResults.innerHTML = html;
        runStatus.className = 'status ' + (data.accepted ? 'ok' : 'err');
        runStatus.textContent = data.accepted ? 'Accepted. All tests passed and the solve is recorded.' : verdictLabel(data.verdict) + '. Fix the failing tests and submit again.';
        if (data.accepted) {
          CodeSquared.markSolved(problem.id, { title: problem.title, difficulty: problem.difficulty });
          CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: langSel.value, action: 'accepted' });
          if (data.progress) {
            var p = CodeSquared.getProgress();
            p.solved = Object.assign({}, p.solved || {}, data.progress.solved || {});
            p.xp = Number(data.progress.xp || 0);
            p.streak = Number(data.progress.streak || 0);
            p.lastActiveDay = data.progress.lastActiveDay || p.lastActiveDay;
            CodeSquared.saveProgress(p);
          }
          document.getElementById('solvedPill').style.display = '';
        } else {
          CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: langSel.value, action: data.verdict || 'wrong_answer' });
        }
      } catch (err) {
        var message = err && err.message ? err.message : 'Could not verify the submission.';
        runStatus.className = 'status err';
        runStatus.textContent = message;
        runResults.innerHTML = '<div class="alert warn">' + esc(message) + '</div>';
      } finally {
        judgeBtn.disabled = false; judgeBtn.textContent = 'Submit solution';
      }
    });
    document.getElementById('bookmarkBtn').addEventListener('click', function () { var on = CodeSquared.toggleBookmark(problem.id); this.textContent = on ? 'Saved' : 'Save'; document.getElementById('savedPill').style.display = on ? '' : 'none'; });

    // initial load
    refresh();
  }

  fetch('/data/problems.json', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (list) {
    var id = getId();
    var problem = (list || []).find(function (p) { return p.id === id || p.slug === id; });
    if (!problem) { root.innerHTML = '<div class="notice">Problem not found. <a href="/practice" style="color:#9ec1ff">Back to Practice</a></div>'; return; }
    document.title = problem.title + ' - CODE SQUARED';
    render(problem);
  }).catch(function (err) { root.innerHTML = '<div class="notice">Could not load problem. ' + esc(err.message) + '</div>'; });
})();
