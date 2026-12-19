/* Learning roadmap + lesson page behaviour (works without an account).
 * Track pages: local progress from code_squared_lessons_v1.
 * Lesson pages: load the lesson code into the embedded compiler and run it.
 */
(function () {
  'use strict';

  var LESSON_KEY = 'code_squared_lessons_v1';

  function $(id) { return document.getElementById(id); }
  function readLessons() {
    try { return JSON.parse(localStorage.getItem(LESSON_KEY) || '[]') || []; } catch (_) { return []; }
  }
  function writeLessons(list) {
    try { localStorage.setItem(LESSON_KEY, JSON.stringify(list || [])); } catch (_) {}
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
        var id = row.id.replace('lesson-', '');
        var on = read.indexOf(id) !== -1;
        if (on) done += 1;
        row.classList.toggle('read', on);
      });
      box.textContent = total ? (done + ' of ' + total + ' lessons marked read on this device') : 'no lessons yet';
      if (window.CodeSquared) { try { CodeSquared.setLessonRead ? null : null; } catch (_) {} }
    }
    paint();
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
            if (feedback) { feedback.textContent = 'Correct! ' + explain; feedback.className = 'quiz-feedback ok'; }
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
    if (markBtn) {
      var id = markBtn.getAttribute('data-lesson');
      var read = readLessons();
      if (id && read.indexOf(id) !== -1) { markBtn.textContent = 'Read'; markBtn.classList.add('ghost'); }
      markBtn.addEventListener('click', function () {
        var list = readLessons();
        var idx = list.indexOf(id);
        if (idx === -1) { list.push(id); writeLessons(list); markBtn.textContent = 'Read'; markBtn.classList.add('ghost'); setMsg('Lesson marked as read on this device.'); }
        else { list.splice(idx, 1); writeLessons(list); markBtn.textContent = 'Mark lesson read'; markBtn.classList.remove('ghost'); setMsg('Lesson unmarked.'); }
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
        onReady: function () { setMsg('Compiler ready. Press Run example to execute it.', true); },
        onLoaded: function () { setMsg('Example loaded. Running…'); },
        onResult: function (r) { setMsg(r && r.status ? String(r.status) : 'Run finished.', true); }
      });
      return bridge;
    }
    if (runBtn) {
      runBtn.addEventListener('click', function () {
        var b = loadCode();
        if (!b) { setMsg('Compiler bridge unavailable. Open the compiler in a new tab.'); return; }
        var code = document.querySelector('.example-code code') || document.querySelector('.code-block code');
        var payload = {
          lang: runBtn.getAttribute('data-lang') || 'python',
          code: code ? code.textContent : '',
          title: document.title.replace(' - CODE SQUARED', '')
        };
        b.loadCode(payload);
        b.whenReady(function () {
          b.loadCode(payload);
          setTimeout(function () { b.run(); }, 400);
        });
        setMsg('Sending the example to the compiler…');
        if (window.CodeSquared) { try { CodeSquared.addSubmission({ problemId: runBtn.getAttribute('data-lesson') || 'lesson', title: payload.title, lang: payload.lang, action: 'opened_in_compiler' }); } catch (_) {} }
      });
    }
    initLesson.marks = function () { return readLessons(); };
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTrack();
    initLesson();
    initQuiz();
  });
})();