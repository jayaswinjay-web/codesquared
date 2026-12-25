/* Problem page extras: mentor chat and per-problem discussion / solution sharing. */
(function () {
  'use strict';

  var problem = window.__PROBLEM__;
  if (!problem) return;
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function authApi(path, opts) {
    if (!window.CodeSquaredAuth || typeof window.CodeSquaredAuth.api !== 'function') return Promise.reject(new Error('Sign in to use this feature.'));
    return window.CodeSquaredAuth.api(path, opts || {});
  }
  function setStatus(el, text, ok) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }
  function fmtWhen(value) {
    if (!value) return '';
    var s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) s = s.replace(' ', 'T') + 'Z';
    var d = new Date(s);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }
  function langLabel(v) {
    return ({ python: 'Python', javascript: 'Node.js', c: 'C', cpp: 'C++', java: 'Java', csharp: 'C#', node: 'Node.js', react: 'React', sql: 'SQL', typescript: 'TypeScript', go: 'Go', rust: 'Rust', jts: 'JTS GO' })[v] || v || '';
  }

  /* ---------------- Mentor ---------------- */
  var mentorInput = $('mentorInput'), mentorAskBtn = $('mentorAskBtn'), mentorStatus = $('mentorStatus'),
      mentorReply = $('mentorReply'), mentorMode = $('mentorMode');
  function askMentor(message) {
    var text = String(message == null ? (mentorInput ? mentorInput.value : '') : message).trim();
    if (!text) { setStatus(mentorStatus, 'Type a question for the mentor first.', false); return; }
    if (mentorAskBtn) mentorAskBtn.disabled = true;
    setStatus(mentorStatus, 'Thinking…', true);
    var codeArea = $('codeArea');
    authApi('/api/mentor', {
      method: 'POST',
      body: { problemId: problem.id, message: text, code: codeArea ? codeArea.value : '' }
    }).then(function (data) {
      if (mentorMode) mentorMode.textContent = data && data.mode === 'ai' ? 'AI-generated guidance' : 'Guided hints';
      if (mentorReply) mentorReply.textContent = String((data && data.reply) || '') + (data && data.notice ? '\n\n' + data.notice : '');
      setStatus(mentorStatus, 'Reply ready.', true);
      if (mentorInput) mentorInput.value = '';
    }).catch(function (err) {
      var msg = err && err.message ? err.message : 'Could not reach the mentor.';
      setStatus(mentorStatus, msg, false);
      if (mentorReply) mentorReply.textContent = '';
    }).then(function () { if (mentorAskBtn) mentorAskBtn.disabled = false; });
  }
  if (mentorAskBtn) mentorAskBtn.addEventListener('click', function () { askMentor(); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-mentor-prompt]'), function (btn) {
    btn.addEventListener('click', function () {
      var prompt = btn.getAttribute('data-mentor-prompt') || '';
      if (mentorInput) mentorInput.value = prompt;
      askMentor(prompt);
    });
  });

  /* ---------------- Discussion & solutions ---------------- */
  var postForm = $('postForm'), postKind = $('postKind'), postTitle = $('postTitle'), postBody = $('postBody'),
      solutionFields = $('solutionFields'), postLang = $('postLang'), postCode = $('postCode'),
      postSubmitBtn = $('postSubmitBtn'), postStatus = $('postStatus'), postList = $('postList'),
      copyCurrentCodeBtn = $('copyCurrentCodeBtn');
  var postFilter = 'all';
  var postsLoading = false;

  function syncPostKind() {
    if (!postKind || !solutionFields) return;
    var isSolution = postKind.value === 'solution';
    solutionFields.hidden = !isSolution;
    if (postBody) postBody.placeholder = isSolution ? 'Optional note about your solution...' : 'Explain your question or approach...';
  }
  if (postKind) {
    syncPostKind();
    postKind.addEventListener('change', syncPostKind);
  }
  if (copyCurrentCodeBtn) copyCurrentCodeBtn.addEventListener('click', function () {
    var codeArea = $('codeArea'), langSel = $('langSel');
    if (postCode && codeArea) postCode.value = codeArea.value || '';
    if (postLang && langSel) postLang.value = langSel.value || postLang.value;
    if (postCode) postCode.focus();
  });

  function renderPosts(posts) {
    if (!postList) return;
    if (!posts.length) {
      postList.innerHTML = postFilter === 'solution'
        ? '<p class="small muted" style="margin:0">No shared solutions for this problem yet. Be the first to share your approach.</p>'
        : (postFilter === 'discussion'
          ? '<p class="small muted" style="margin:0">No discussions for this problem yet. Ask the first question.</p>'
          : '<p class="small muted" style="margin:0">No posts yet. Start the discussion or share a solution.</p>');
      return;
    }
    postList.innerHTML = posts.map(function (p) {
      var isSolution = p.kind === 'solution';
      var author = p.author ? esc(p.author.displayName) + ' <span class="small muted">@' + esc(p.author.username) + '</span>' : '<span class="small muted">Deleted learner</span>';
      return '<article class="post-card" data-post-id="' + esc(p.id) + '">' +
        '<div class="post-head"><div>' + author + ' <span class="pill' + (isSolution ? ' easy' : '') + '">' + (isSolution ? 'Solution' : 'Discussion') + '</span>' +
          ' <span class="small muted">' + esc(fmtWhen(p.createdAt)) + '</span></div>' +
          (isSolution && p.language ? '<span class="pill">' + esc(langLabel(p.language)) + '</span>' : '') + '</div>' +
        (p.title ? '<div style="font-weight:600;margin:4px 0">' + esc(p.title) + '</div>' : '') +
        (p.body ? '<div class="post-body">' + esc(p.body) + '</div>' : '') +
        (isSolution && p.code ? '<pre class="code"><code>' + esc(p.code) + '</code></pre>' : '') +
        '<div class="post-actions"><button type="button" class="btn small' + (p.voted ? '' : ' ghost') + '" data-post-action="vote" aria-pressed="' + (p.voted ? 'true' : 'false') + '">Helpful (' + esc(p.votes) + ')</button>' +
          (!p.mine ? (p.reported
            ? '<button type="button" class="btn small ghost" data-post-action="report" aria-pressed="true" disabled>Reported</button>'
            : '<button type="button" class="btn small ghost" data-post-action="report" aria-pressed="false">Report</button>') : '') +
          (p.canDelete ? '<button type="button" class="btn small ghost" data-post-action="delete">Delete</button>' : '') +
        '</div></article>';
    }).join('');
  }

  function loadPosts() {
    if (!postList || postsLoading) return;
    postsLoading = true;
    authApi('/api/discussions?problemId=' + encodeURIComponent(problem.id) + '&kind=' + encodeURIComponent(postFilter === 'all' ? '' : postFilter))
      .then(function (data) { renderPosts(Array.isArray(data && data.posts) ? data.posts : []); })
      .catch(function (err) {
        postList.innerHTML = '<p class="small muted" style="margin:0">Could not load posts: ' + esc(err && err.message ? err.message : 'try again') + '</p>';
      })
      .then(function () { postsLoading = false; });
  }

  if (postList) {
    postList.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-post-action]') : null;
      if (!btn) return;
      var card = btn.closest('[data-post-id]');
      if (!card) return;
      var postId = card.getAttribute('data-post-id');
      var action = btn.getAttribute('data-post-action');
      if (action === 'vote') {
        btn.disabled = true;
        authApi('/api/discussions/' + encodeURIComponent(postId), { method: 'POST', body: {} })
          .then(function (res) {
            btn.textContent = 'Helpful (' + res.votes + ')';
            btn.setAttribute('aria-pressed', res.voted ? 'true' : 'false');
            btn.classList.toggle('ghost', !res.voted);
          })
          .catch(function (err) { setStatus(postStatus, err && err.message ? err.message : 'Vote failed.', false); })
          .then(function () { btn.disabled = false; });
      } else if (action === 'report') {
        var reason = window.prompt('Report this post to moderators? Add a short reason (optional):', '');
        if (reason === null) return;
        btn.disabled = true;
        authApi('/api/discussions/report', { method: 'POST', body: { postId: postId, reason: reason } })
          .then(function () {
            btn.textContent = 'Reported';
            btn.setAttribute('aria-pressed', 'true');
            btn.disabled = true;
            setStatus(postStatus, 'Reported to moderators.', true);
          })
          .catch(function (err) {
            setStatus(postStatus, err && err.message ? err.message : 'Could not send the report.', false);
            btn.disabled = false;
          });
      } else if (action === 'delete') {
        if (!window.confirm('Delete this post?')) return;
        btn.disabled = true;
        authApi('/api/discussions/' + encodeURIComponent(postId), { method: 'DELETE' })
          .then(function () { setStatus(postStatus, 'Post deleted.', true); loadPosts(); })
          .catch(function (err) { setStatus(postStatus, err && err.message ? err.message : 'Delete failed.', false); btn.disabled = false; });
      }
    });
  }

  if (postForm) postForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var kind = postKind ? postKind.value : 'discussion';
    var body = postBody ? postBody.value.trim() : '';
    var code = postCode ? postCode.value.trim() : '';
    if (kind === 'discussion' && body.length < 2) { setStatus(postStatus, 'Write a question or comment first.', false); return; }
    if (kind === 'solution' && code.length < 10) { setStatus(postStatus, 'Paste your solution code (at least 10 characters).', false); return; }
    if (postSubmitBtn) postSubmitBtn.disabled = true;
    setStatus(postStatus, 'Posting…', true);
    authApi('/api/discussions', {
      method: 'POST',
      body: {
        problemId: problem.id, kind: kind,
        title: postTitle ? postTitle.value.trim() : '',
        body: body, code: code,
        language: postLang ? postLang.value : 'python'
      }
    }).then(function () {
      if (postBody) postBody.value = '';
      if (postTitle) postTitle.value = '';
      if (postCode) postCode.value = '';
      setStatus(postStatus, 'Posted.', true);
      loadPosts();
    }).catch(function (err) {
      setStatus(postStatus, err && err.message ? err.message : 'Could not post right now.', false);
    }).then(function () { if (postSubmitBtn) postSubmitBtn.disabled = false; });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-post-filter]'), function (btn) {
    btn.addEventListener('click', function () {
      var f = btn.getAttribute('data-post-filter') || 'all';
      if (f === postFilter) return;
      postFilter = f;
      Array.prototype.forEach.call(document.querySelectorAll('[data-post-filter]'), function (b) {
        var on = b === btn;
        b.classList.toggle('ghost', !on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      loadPosts();
    });
  });

  syncPostKind();
  loadPosts();
})();
