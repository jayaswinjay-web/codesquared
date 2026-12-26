/* Learning roadmap + lesson page behavior (works without an account).
 * Track pages: local progress from code_squared_lessons_v1.
 * Lesson pages: load the lesson code into the embedded compiler and run it.
 */
(function () {
  'use strict';

  var LESSON_KEY = 'code_squared_lessons_v1';
  var accountSync = null;

  function $(id) { return document.getElementById(id); }
  function inlineHtml(text) {
    return String(text == null ? '' : text)
      .replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      })
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function readLessons() {
    if (window.CodeSquared && typeof CodeSquared.getLessons === 'function') return CodeSquared.getLessons();
    try { return JSON.parse(localStorage.getItem(LESSON_KEY) || '[]') || []; } catch (_) { return []; }
  }
  function writeLessons(list) {
    if (window.CodeSquared && typeof CodeSquared.saveLessons === 'function') { CodeSquared.saveLessons(list || []); return; }
    try { localStorage.setItem(LESSON_KEY, JSON.stringify(list || [])); } catch (_) {}
  }
  function pushLessons(list) {
    if (!window.CodeSquaredAuth || typeof window.CodeSquaredAuth.api !== 'function') return Promise.resolve(false);
    return window.CodeSquaredAuth.api('/api/progress', {
      method: 'POST', body: { progress: { lessons: list || [] } }
    }).then(function () { return true; }).catch(function () { return false; });
  }
  function syncFromAccount() {
    if (!window.CodeSquaredAuth || typeof window.CodeSquaredAuth.api !== 'function') return Promise.resolve(readLessons());
    if (!accountSync) {
      accountSync = window.CodeSquaredAuth.api('/api/progress').then(function (data) {
        var server = (data && data.progress && Array.isArray(data.progress.lessons)) ? data.progress.lessons : [];
        var local = readLessons();
        var merged = local.slice();
        server.forEach(function (id) { if (typeof id === 'string' && merged.indexOf(id) === -1) merged.push(id); });
        writeLessons(merged);
        var missingOnServer = merged.some(function (id) { return server.indexOf(id) === -1; });
        if (missingOnServer) return pushLessons(merged).then(function () { return merged; });
        return merged;
      }).catch(function () { return readLessons(); });
    }
    return accountSync;
  }

  /* ---------------- track page ---------------- */
  function initTrack() {
    var box = $('trackProgress');
    if (!box) return;
    var rows = document.querySelectorAll('.lesson-row');
    var total = rows.length;
    function paint() {
      var read = readLessons();
      var done = 0;
      rows.forEach(function (row) {
        var id = row.id.replace(/^(lesson-|read-)/, '');
        var on = read.indexOf(id) !== -1;
        if (on) done += 1;
        row.classList.toggle('read', on);
      });
      box.textContent = total ? (done + ' of ' + total + ' lessons marked read') : 'no lessons yet';
      if (window.CodeSquared) { try { CodeSquared.setLessonRead ? null : null; } catch (_) {} }
    }
    paint();
    syncFromAccount().then(paint);
    rows.forEach(function (row) {
      row.addEventListener('click', function (ev) {
        var link = row.querySelector('a');
        if (ev.target === link) return;
        if (link) location.href = link.href;
      });
    });
  }

  /* ---------------- lesson page ---------------- */
  /* ---------------- quiz ---------------- */
  function initQuiz() {
    var cards = document.querySelectorAll('[data-quiz]');
    cards.forEach(function (card) {
      var answer = parseInt(card.getAttribute('data-answer'), 10);
      var explain = card.getAttribute('data-explain') || '';
      var feedback = card.querySelector('.quiz-feedback');
      var opts = card.querySelectorAll('.quiz-opt');
      opts.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var picked = parseInt(btn.getAttribute('data-i'), 10);
          opts.forEach(function (o) { o.classList.remove('correct', 'wrong'); });
          if (picked === answer) {
            btn.classList.add('correct');
            if (feedback) { feedback.innerHTML = 'Correct! ' + inlineHtml(explain); feedback.className = 'quiz-feedback ok'; }
          } else {
            btn.classList.add('wrong');
            if (feedback) { feedback.textContent = 'Not quite. Try again and think about what the lesson said.'; feedback.className = 'quiz-feedback bad'; }
          }
        });
      });
    });
  }

  function initLesson() {
    var runBtn = $('runExampleBtn');
    var markBtn = $('markReadBtn');
    var status = $('lessonStatus');
    var frame = $('lessonCompiler');
    var bridge = null;
    var pendingRun = false;
    var frameRevealed = false;
    function revealFrame() {
      if (!frame || frameRevealed) return;
      frameRevealed = true;
      frame.style.opacity = '1';
    }
    if (frame) {
      frame.style.opacity = '0';
      frame.style.transition = 'opacity .2s ease';
      setTimeout(revealFrame, 8000);
    }
    if (markBtn) {
      var id = markBtn.getAttribute('data-lesson');
      var paintMark = function () {
        var read = readLessons();
        if (id && read.indexOf(id) !== -1) { markBtn.textContent = 'Read'; markBtn.classList.add('ghost'); }
        else { markBtn.textContent = 'Mark lesson read'; markBtn.classList.remove('ghost'); }
      };
      paintMark();
      syncFromAccount().then(paintMark);
      markBtn.addEventListener('click', function () {
        markBtn.disabled = true;
        syncFromAccount().then(function () {
          var list = readLessons();
          var idx = list.indexOf(id);
          var nowRead = idx === -1;
          if (nowRead) list.push(id); else list.splice(idx, 1);
          writeLessons(list);
          paintMark();
          setMsg('Saving lesson progress…');
          pushLessons(list).then(function (ok) {
            if (nowRead) setMsg(ok ? 'Lesson marked as read and saved to your account.' : 'Lesson marked as read in this browser.', ok);
            else setMsg(ok ? 'Lesson unmarked and removed from your account progress.' : 'Lesson unmarked in this browser.', ok);
            markBtn.disabled = false;
          });
        });
      });
    }
    function setMsg(text, ok) {
      if (!status) return;
      status.textContent = text || '';
      status.className = 'status ' + (ok ? 'ok' : (text ? 'warn' : ''));
    }
    function loadCode() {
      if (!frame || !window.CSCompilerBridge) return null;
      if (bridge) return bridge;
      bridge = CSCompilerBridge.attach(frame, {
        origin: location.origin,
        onReady: function () {
          if (!pendingRun) setMsg('Compiler ready. Press Run example to execute it.', true);
        },
        onLoaded: function () {
          revealFrame();
          if (!pendingRun) return;
          pendingRun = false;
          setMsg('Example loaded. Running…');
          setTimeout(function () { if (bridge) bridge.run(); }, 150);
        },
        onResult: function (r) { revealFrame(); setMsg(r && r.status ? String(r.status) : 'Run finished.', true); }
      });
      return bridge;
    }
    function examplePayload() {
      var code = document.querySelector('.example-code code') || document.querySelector('.code-block code');
      return {
        lang: (runBtn && runBtn.getAttribute('data-lang')) || 'python',
        code: code ? code.textContent : '',
        title: document.title.replace(' - CODE SQUARED', '')
      };
    }
    if (runBtn) {
      runBtn.addEventListener('click', function () {
        var b = loadCode();
        if (!b) { setMsg('Compiler bridge unavailable. Open the compiler in a new tab.'); return; }
        var payload = examplePayload();
        pendingRun = true;
        revealFrame();
        setMsg('Sending the example to the compiler…');
        var send = function () { b.loadCode(payload); };
        if (b.isReady()) send(); else b.whenReady(send);
        if (window.CodeSquared) { try { CodeSquared.addSubmission({ problemId: runBtn.getAttribute('data-lesson') || 'lesson', title: payload.title, lang: payload.lang, action: 'opened_in_compiler' }); } catch (_) {} }
      });
      // Show the lesson's own example in the compiler from the start instead of
      // the playground's default demo program. Running still needs the button.
      var b0 = loadCode();
      if (b0) {
        setMsg('Loading compiler…');
        var initial = examplePayload();
        var loadInitial = function () { b0.loadCode(initial); };
        if (b0.isReady()) loadInitial(); else b0.whenReady(loadInitial);
      }
    }
    initLesson.marks = function () { return readLessons(); };
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTrack();
    initLesson();
    initQuiz();
  });
})();