(function () {
  var root = document.getElementById('problemRoot');
  function esc(s) { return CodeSquared.escapeHtml(s == null ? '' : String(s)); }
  function getId() { return new URLSearchParams(location.search).get('id') || ''; }
  function langLabel(l) { return ({ python:'Python', javascript:'Node.js', c:'C', cpp:'C++', java:'Java', csharp:'C#', node:'Node.js', react:'React', jts:'JTS GO' })[l] || l; }
  function playgroundLang(l) { return l === 'javascript' ? 'node' : l; }
  function normalize(s) { return String(s == null ? '' : s).replace(/\r\n/g,'\n').trimEnd(); }

  function runJsOnce(code, input) {
    return new Promise(function (resolve) {
      var workerCode = "self.console={log:function(){self.__out.push(Array.from(arguments).join(' '));},error:function(){self.__out.push(Array.from(arguments).join(' '));}};self.__out=[];const fs={readFileSync:function(p){if(p===0||p==='/dev/stdin') return self.__input; return '';}};const process={stdin:{},stdout:{write:(s)=>self.__out.push(String(s))},env:{}};self.onmessage=async function(e){self.__input=e.data.input||'';try{const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;const fn=new AsyncFunction('fs','process','input','__input', e.data.code + \"\\n; if (typeof main==='function') { return await main(); }\"); const r=fn(fs,process,self.__input,self.__input); await r; self.postMessage({stdout:self.__out.join('\\n')+(self.__out.length?'\\n':''),err:''});}catch(err){self.postMessage({stdout:self.__out.join('\\n')+(self.__out.length?'\\n':''),err:String(err&&err.message||err)});}};";
      var blob = new Blob([workerCode], {type:'application/javascript'});
      var w = new Worker(URL.createObjectURL(blob));
      var done=false; var timer=setTimeout(function(){ if(done) return; done=true; try{w.terminate();}catch(e){} resolve({stdout:'',err:'Time limit exceeded (2s)'}); }, 2000);
      w.onmessage=function(e){ if(done) return; done=true; clearTimeout(timer); try{w.terminate();}catch(_){} resolve(e.data||{stdout:'',err:''}); };
      w.onerror=function(e){ if(done) return; done=true; clearTimeout(timer); try{w.terminate();}catch(_){} resolve({stdout:'', err:String(e.message||e)}); };
      w.postMessage({ code: code, input: input });
    });
  }
  async function runJsTests(code, tests) {
    var results=[]; for (var i=0;i<tests.length;i++){ var t=tests[i]; var out=await runJsOnce(code,t.input||''); results.push({i:i+1, ok: normalize(out.stdout)===normalize(t.output||''), expected:t.output||'', got:out.stdout||'', err:out.err||''}); } return results;
  }

  function render(problem) {
    var langs = problem.supportedLanguages || ['python'];
    var preferred = new URLSearchParams(location.search).get('lang');
    if (preferred === 'node') preferred = 'javascript';
    var currentLang = (preferred && langs.indexOf(preferred) !== -1) ? preferred : langs[0];
    var starter = (problem.starterCode && (problem.starterCode[currentLang] || problem.starterCode.python)) || '';
    var solved = CodeSquared.isSolved(problem.id);
    var bookmarked = CodeSquared.isBookmarked(problem.id);

    root.innerHTML =
      '<section class="page-hero" style="padding-top:10px">' +
        '<p class="small muted"><a href="/practice" style="color:#9ec1ff;text-decoration:none">← Back to Practice</a></p>' +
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
            '<p>' + esc(problem.statement) + '</p>' +
            '<h3>Input format</h3><p>' + esc(problem.inputFormat || '') + '</p>' +
            '<h3>Output format</h3><p>' + esc(problem.outputFormat || '') + '</p>' +
            '<h3>Constraints</h3><ul>' + (problem.constraints||[]).map(function(c){return '<li>'+esc(c)+'</li>';}).join('') + '</ul>' +
            '<h3>Examples</h3>' + (problem.examples||[]).map(function(ex,i){
              return '<div style="margin-bottom:12px"><div class="small muted">Example ' + (i+1) + '</div><pre class="code">Input:\n' + esc(ex.input || '(none)') + '\n\nOutput:\n' + esc(ex.output || '') + '</pre></div>';
            }).join('') +
            '<h3>Sample tests</h3>' +
            '<div id="tests"></div>' +
          '</div>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="panel-head"><h2>Compiler</h2><div class="btn-row" style="margin:0">' +
            '<select id="langSel" aria-label="Language">' + langs.map(function(l){ return '<option value="'+esc(l)+'"'+(l===currentLang?' selected':'')+'>'+esc(langLabel(l))+'</option>'; }).join('') + '</select>' +
            '<button class="btn primary" id="loadCompiler" type="button">Load in compiler</button>' +
            '<button class="btn" id="runSamples" type="button">Run JS sample tests</button>' +
            '<button class="btn" id="markSolved" type="button">Mark solved</button>' +
          '</div></div>' +
          '<div class="panel-body" style="padding:0">' +
            '<div style="padding:12px 16px;border-bottom:1px solid var(--border)" class="small muted">Single Code² compiler (same playground runtime). Choose language, edit code, load it into compiler, run and test.</div>' +
            '<textarea id="codeArea" spellcheck="false" style="width:100%;min-height:180px;background:#10151d;color:#dce5f2;border:0;border-bottom:1px solid var(--border);padding:14px;font:13px/1.7 IBM Plex Mono,ui-monospace,monospace;resize:vertical;display:block"></textarea>' +
            '<iframe id="compilerFrame" title="Code Squared compiler" src="/playground?lang=' + encodeURIComponent(playgroundLang(currentLang)) + '&embed=1" style="width:100%;min-height:620px;border:0;display:block;background:#161a22"></iframe>' +
            '<div style="padding:12px 16px;border-top:1px solid var(--border)">' +
              '<div id="runStatus" class="status"></div><div id="runResults" style="margin-top:10px"></div>' +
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

    function currentStarter() { return (problem.starterCode && (problem.starterCode[currentLang] || '')) || '// Starter code not available for this language yet.'; }
    function loadIntoCompiler() {
      var code = codeArea.value || currentStarter();
      try { localStorage.setItem('code_squared_problem_handoff', JSON.stringify({ lang: playgroundLang(currentLang), code: code, problemId: problem.id, problemTitle: problem.title })); } catch (e) {}
      frame.src = '/playground?lang=' + encodeURIComponent(playgroundLang(currentLang)) + '&only=1&embed=1';
      CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: 'opened_in_compiler' });
    }

    function refresh() { currentLang = langSel.value; codeArea.value = currentStarter(); runStatus.textContent=''; runResults.innerHTML=''; loadIntoCompiler(); }
    langSel.addEventListener('change', refresh);
    testsEl.innerHTML = (problem.tests||[]).slice(0,3).map(function(t,i){
      return '<div style="margin-bottom:10px"><div class="small muted">Test ' + (i+1) + '</div><pre class="code">Input:\n' + esc(t.input || '(none)') + '\nExpected output:\n' + esc(t.output || '') + '</pre></div>';
    }).join('') || '<p class="small muted">No sample tests.</p>';

    document.getElementById('loadCompiler').addEventListener('click', loadIntoCompiler);
    document.getElementById('runSamples').addEventListener('click', async function () {
      var lang = langSel.value; runResults.innerHTML='';
      if (lang !== 'javascript') { runStatus.className='status'; runStatus.textContent='JS sample tests run here in-browser. For '+langLabel(lang)+', load code into the compiler and compare with sample tests.'; return; }
      runStatus.className='status'; runStatus.textContent='Running sample tests...';
      var results = await runJsTests(codeArea.value, (problem.tests||[]).slice(0,3));
      var passed = results.filter(function(r){return r.ok;}).length;
      runStatus.className='status ' + (passed===results.length ? 'ok':'err');
      runStatus.textContent = passed + '/' + results.length + ' sample tests passed.';
      runResults.innerHTML = results.map(function(r){ return '<div class="card" style="margin-bottom:8px;padding:12px"><div style="font-weight:600;color:'+(r.ok?'#8fe0a0':'#ff9a9a')+'">' + (r.ok?'Passed':'Failed') + ' Test ' + r.i + '</div>' + (!r.ok ? '<pre class="code" style="margin-top:8px">Expected:\n'+esc(r.expected)+'\n\nGot:\n'+esc(r.got)+(r.err?'\n\nError:\n'+esc(r.err):'')+'</pre>' : '') + '</div>'; }).join('');
      if (passed===results.length && results.length>0) { CodeSquared.markSolved(problem.id,{title:problem.title,difficulty:problem.difficulty}); CodeSquared.addSubmission({problemId:problem.id,title:problem.title,lang:lang,action:'sample_tests_passed'}); document.getElementById('solvedPill').style.display=''; }
      else { CodeSquared.addSubmission({problemId:problem.id,title:problem.title,lang:lang,action:'sample_tests_failed'}); }
    });
    document.getElementById('markSolved').addEventListener('click', function () { CodeSquared.markSolved(problem.id, { title: problem.title, difficulty: problem.difficulty }); CodeSquared.addSubmission({ problemId: problem.id, title: problem.title, lang: currentLang, action: 'marked_solved' }); document.getElementById('solvedPill').style.display = ''; this.textContent='Solved'; });
    document.getElementById('bookmarkBtn').addEventListener('click', function () { var on = CodeSquared.toggleBookmark(problem.id); this.textContent = on ? 'Saved' : 'Save'; document.getElementById('savedPill').style.display = on ? '' : 'none'; });

    // initial load
    refresh();
  }

  fetch('./data/problems.json').then(function (r) { return r.json(); }).then(function (list) {
    var id = getId();
    var problem = (list || []).find(function (p) { return p.id === id || p.slug === id; });
    if (!problem) { root.innerHTML = '<div class="notice">Problem not found. <a href="/practice" style="color:#9ec1ff">Back to Practice</a></div>'; return; }
    document.title = problem.title + ' - Code Squared';
    render(problem);
  }).catch(function (err) { root.innerHTML = '<div class="notice">Could not load problem. ' + esc(err.message) + '</div>'; });
})();
