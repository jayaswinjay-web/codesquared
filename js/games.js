/* Quiz sprint game: 60-second quiz built from the CODE SQUARED lesson quizzes.
 * Questions are loaded only for signed-in learners (same gating as lessons);
 * the best score stays in this browser. */
(function () {
  'use strict';

  var BEST_KEY = 'code_squared_quiz_best_v1';
  var CERT_KEY = 'code_squared_quiz_cert_v1';
  var SECONDS = 60;
  var root = document.getElementById('quizBody');
  if (!root) return;

  var pool = [];
  var queue = [];
  var qIndex = 0;
  var score = 0;
  var answered = 0;
  var current = null;
  var timer = null;
  var timeLeft = SECONDS;
  var playing = false;
  var userName = 'CODE SQUARED learner';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function getBest() {
    try { return Number(localStorage.getItem(BEST_KEY) || 0) || 0; } catch (_) { return 0; }
  }
  function setBest(n) {
    try { localStorage.setItem(BEST_KEY, String(n)); } catch (_) {}
  }
  function getCert() {
    try {
      var c = JSON.parse(localStorage.getItem(CERT_KEY) || 'null');
      if (c && typeof c.name === 'string' && typeof c.score === 'number' && typeof c.answered === 'number') return c;
    } catch (_) {}
    return null;
  }
  function setCert(cert) {
    try { localStorage.setItem(CERT_KEY, JSON.stringify(cert)); } catch (_) {}
  }
  function formatDate(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (_) { return d.toISOString().slice(0, 10); }
  }
  function certHtml(cert) {
    var issued = String(cert.at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    return '<div class="quiz-cert" id="quizCertCard"><div class="quiz-cert-frame">' +
      '<p class="quiz-cert-seal">CODE SQUARED &#183; Quiz Sprint certificate</p>' +
      '<h2 id="quizCertTitle">Certificate of Completion</h2>' +
      '<p class="quiz-cert-sub">This certifies that</p>' +
      '<p class="quiz-cert-name">' + esc(cert.name) + '</p>' +
      '<p class="quiz-cert-sub">completed the CODE SQUARED Quiz Sprint on ' + esc(formatDate(cert.at)) +
      ' and answered ' + cert.score + ' of ' + cert.answered + ' question' + (cert.answered === 1 ? '' : 's') + ' correctly.</p>' +
      '<div class="quiz-cert-meta"><span>Issued: ' + esc(issued) + '</span>' +
      '<span>Personal practice record &#183; based on this browser\'s quiz attempt</span>' +
      '<span>codesquared.pages.dev</span></div>' +
      '<div class="btn-row no-print" style="justify-content:center;margin-top:18px">' +
      '<button class="btn primary" id="quizCertPrint" type="button">Print / save as PDF</button>' +
      '<button class="btn ghost" id="quizCertClose" type="button">Close certificate</button></div>' +
      '</div></div>';
  }
  function showCertificate(cert) {
    var sec = document.getElementById('quizCertSection');
    var mount = document.getElementById('quizCertMount');
    if (!sec || !mount || !cert) return;
    mount.innerHTML = certHtml(cert);
    sec.hidden = false;
    var printBtn = document.getElementById('quizCertPrint');
    var closeBtn = document.getElementById('quizCertClose');
    function stopPrint() { document.body.classList.remove('print-quiz-cert'); }
    if (printBtn) printBtn.addEventListener('click', function () {
      document.body.classList.add('print-quiz-cert');
      window.print();
    });
    if (closeBtn) closeBtn.addEventListener('click', function () { sec.hidden = true; });
    window.addEventListener('afterprint', stopPrint);
    try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { sec.scrollIntoView(); }
  }
  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function buildPool(lessons) {
    var out = [];
    (Array.isArray(lessons) ? lessons : []).forEach(function (lesson) {
      if (!lesson || !Array.isArray(lesson.quiz)) return;
      lesson.quiz.forEach(function (q, qi) {
        if (!q || typeof q.question !== 'string' || !Array.isArray(q.options) || q.options.length !== 4) return;
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return;
        out.push({
          key: lesson.id + ':' + qi,
          question: q.question,
          options: q.options.slice(),
          answer: q.answer,
          explanation: q.explanation || '',
          source: lesson.title || ''
        });
      });
    });
    return out;
  }

  function stopTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function startGame() {
    if (!pool.length) return;
    stopTimer();
    playing = true;
    score = 0; answered = 0; qIndex = 0;
    queue = shuffle(pool);
    timeLeft = SECONDS;
    renderQuestion();
    timer = setInterval(function () {
      timeLeft -= 1;
      var timeEl = document.getElementById('quizTime');
      if (timeEl) timeEl.textContent = timeLeft + 's';
      if (timeLeft <= 0) endGame();
    }, 1000);
  }

  function endGame() {
    if (!playing) return;
    playing = false;
    stopTimer();
    var best = getBest();
    if (score > best) { best = score; setBest(best); }
    var cert = null;
    if (answered > 0) {
      cert = { name: userName, score: score, answered: answered, at: new Date().toISOString() };
      setCert(cert);
    }
    if (window.CodeSquared && typeof CodeSquared.markActivity === 'function') {
      try { CodeSquared.markActivity(); } catch (_) {}
    }
    root.innerHTML =
      '<div class="status ok" role="status" style="margin-bottom:6px">Quiz complete. You scored <strong>' + score + '</strong> out of <strong>' + answered + '</strong>.</div>' +
      '<p class="small muted" style="margin:0 0 12px">Best score so far: <strong>' + best + '</strong>.</p>' +
      '<div class="btn-row" style="margin:0"><button class="btn primary" id="quizStartBtn" type="button">Play again</button>' +
      (cert ? '<button class="btn" id="quizCertBtn" type="button">View certificate</button>' : '') + '</div>';
    bindStart();
    var certBtn = document.getElementById('quizCertBtn');
    if (certBtn) certBtn.addEventListener('click', function () { showCertificate(cert); });
  }

  function renderQuestion() {
    if (qIndex >= queue.length) { queue = shuffle(pool); qIndex = 0; }
    current = queue[qIndex];
    if (!current) { endGame(); return; }
    // Shuffle option order per question while tracking the correct original index.
    var order = shuffle([0, 1, 2, 3]);
    var opts = order.map(function (origIndex, displayIndex) {
      return '<button type="button" class="quiz-opt" data-orig="' + origIndex + '" data-display="' + displayIndex + '">' +
        esc(String.fromCharCode(65 + displayIndex)) + '. ' + esc(current.options[origIndex]) + '</button>';
    }).join('');
    root.innerHTML =
      '<div class="quiz-meta"><span class="pill" id="quizScore">Score: ' + score + '</span>' +
      '<span class="pill" id="quizTime">' + timeLeft + 's</span>' +
      '<span class="small muted">Question ' + (answered + 1) + '</span></div>' +
      '<p class="quiz-note small muted">' + esc(current.source ? 'From the lesson: ' + current.source : 'Lesson quiz') + '</p>' +
      '<h3 class="quiz-question" id="quizQuestion" tabindex="-1">' + esc(current.question) + '</h3>' +
      '<div class="quiz-options" id="quizOptions" role="group" aria-labelledby="quizQuestion">' + opts + '</div>' +
      '<p class="status" id="quizFeedback" role="status" aria-live="polite" style="margin:12px 0 0"></p>' +
      '<div class="btn-row" style="margin:12px 0 0"><button class="btn primary" id="quizNextBtn" type="button" hidden>Next question</button>' +
      '<button class="btn ghost" id="quizEndBtn" type="button">End quiz</button></div>';
    var optionButtons = root.querySelectorAll('.quiz-opt');
    Array.prototype.forEach.call(optionButtons, function (btn) {
      btn.addEventListener('click', function () { chooseAnswer(btn); });
    });
    document.getElementById('quizNextBtn').addEventListener('click', function () {
      if (!playing) return;
      qIndex += 1;
      renderQuestion();
      var q = document.getElementById('quizQuestion');
      if (q && q.focus) q.focus();
    });
    document.getElementById('quizEndBtn').addEventListener('click', endGame);
    var q = document.getElementById('quizQuestion');
    if (q && q.focus) q.focus();
  }

  function chooseAnswer(btn) {
    if (!playing || !current || btn.disabled) return;
    var picked = Number(btn.getAttribute('data-orig'));
    var buttons = root.querySelectorAll('.quiz-opt');
    Array.prototype.forEach.call(buttons, function (b) { b.disabled = true; });
    var correctBtn = null;
    Array.prototype.forEach.call(buttons, function (b) {
      if (Number(b.getAttribute('data-orig')) === current.answer) { b.classList.add('correct'); correctBtn = b; }
    });
    answered += 1;
    var correct = picked === current.answer;
    if (correct) { score += 1; }
    else if (btn !== correctBtn) { btn.classList.add('wrong'); }
    var scoreEl = document.getElementById('quizScore');
    if (scoreEl) scoreEl.textContent = 'Score: ' + score;
    var feedback = document.getElementById('quizFeedback');
    if (feedback) {
      feedback.className = 'status ' + (correct ? 'ok' : 'err');
      feedback.textContent = (correct ? 'Correct. ' : 'Not quite. ') + (current.explanation || '');
    }
    var nextBtn = document.getElementById('quizNextBtn');
    if (nextBtn) nextBtn.hidden = false;
  }

  function bindStart() {
    var btn = document.getElementById('quizStartBtn');
    if (btn) btn.addEventListener('click', startGame);
  }

  function renderReady() {
    var best = getBest();
    var savedCert = getCert();
    root.innerHTML =
      '<p class="small muted quiz-note">' + pool.length + ' quiz questions are ready from the lesson library. You have 60 seconds; one point for each correct answer. Wrong answers do not end the run.</p>' +
      '<p class="small muted" style="margin:0 0 12px">Best score so far: <strong>' + best + '</strong>.</p>' +
      '<div class="btn-row" style="margin:0"><button class="btn primary" id="quizStartBtn" type="button">Start quiz</button>' +
      (savedCert ? '<button class="btn ghost" id="quizLastCertBtn" type="button">View last certificate</button>' : '') + '</div>';
    bindStart();
    var lastCertBtn = document.getElementById('quizLastCertBtn');
    if (lastCertBtn) lastCertBtn.addEventListener('click', function () { showCertificate(savedCert); });
  }

  function init() {
    var auth = window.CodeSquaredAuth;
    if (!auth || typeof auth.me !== 'function') return;
    auth.me().then(function (res) {
      if (!res || !res.user) return; // keep the static sign-in prompt
      userName = String(res.user.displayName || res.user.username || 'CODE SQUARED learner').slice(0, 80);
      if (root.querySelector('#quizStartBtn')) return;
      root.innerHTML = '<p class="small muted" style="margin:0">Loading quiz questions…</p>';
      return fetch('/data/lessons.json', { credentials: 'same-origin', headers: { accept: 'application/json' } }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (lessons) {
        pool = buildPool(lessons);
        if (!pool.length) {
          root.innerHTML = '<p class="small muted" style="margin:0">Quiz questions could not be loaded right now. Open a lesson to review its quiz.</p>';
          return;
        }
        renderReady();
      });
    }).catch(function () {
      // Show a retry instead of leaving a loading message or breaking the page.
      if (!root.querySelector('#quizStartBtn')) {
        root.innerHTML = '<p class="small muted" style="margin:0 0 10px">Quiz questions could not be loaded right now.</p>' +
          '<button class="btn small" id="quizRetryBtn" type="button">Try again</button>';
        var retry = document.getElementById('quizRetryBtn');
        if (retry) retry.addEventListener('click', init);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
