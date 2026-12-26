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
    var qWord = cert.answered === 1 ? 'question' : 'questions';
    return '<div class="quiz-cert" id="quizCertCard">' +
      '<div class="quiz-cert-frame"><div class="quiz-cert-inner">' +
      '<div class="quiz-cert-watermark" aria-hidden="true">&lt;/&gt;</div>' +
      '<div class="quiz-cert-brand"><img src="/favicon.svg" alt="" width="24" height="24" aria-hidden="true"><span>CODE SQUARED</span></div>' +
      '<p class="quiz-cert-kicker">CODE SQUARED Quiz Sprint</p>' +
      '<h2 id="quizCertTitle">Certificate of Completion</h2>' +
      '<div class="quiz-cert-rule" aria-hidden="true"><span></span><i></i><span></span></div>' +
      '<p class="quiz-cert-sub">This certificate is presented to</p>' +
      '<p class="quiz-cert-name">' + esc(cert.name) + '</p>' +
      '<p class="quiz-cert-body">for completing the CODE SQUARED Quiz Sprint on <strong>' + esc(formatDate(cert.at)) +
      '</strong> and answering <strong>' + cert.score + ' of ' + cert.answered + '</strong> ' + qWord + ' correctly.</p>' +
      '<div class="quiz-cert-score"><span>Score</span><strong>' + cert.score + ' / ' + cert.answered + '</strong></div>' +
      '<div class="quiz-cert-bottom">' +
      '<div class="quiz-cert-meta"><span class="quiz-cert-label">Issued</span><span class="quiz-cert-date">' + esc(issued) + '</span>' +
      '<span class="quiz-cert-note">Personal practice record &#183; based on this browser\'s quiz attempt</span></div>' +
      '<div class="quiz-cert-medal" aria-hidden="true"><span class="quiz-cert-medal-mark">CS<sup>2</sup></span><span class="quiz-cert-medal-text">QUIZ SPRINT</span></div>' +
      '<div class="quiz-cert-sign"><span class="quiz-cert-sig">CODE SQUARED</span><span class="quiz-cert-sign-label">Learning platform &#183; Quiz Sprint record</span></div>' +
      '</div></div></div>' +
      '<div class="quiz-cert-actions no-print">' +
      '<button class="btn primary" id="quizCertDownload" type="button">Download PNG</button>' +
      '<button class="btn" id="quizCertPrint" type="button">Print / save as PDF</button>' +
      '<button class="btn ghost" id="quizCertClose" type="button">Close</button>' +
      '</div></div>';
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawCertificateCanvas(cert) {
    var W = 1600, H = 1131;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var dateText = formatDate(cert.at);
    var issued = String(cert.at || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    var qWord = cert.answered === 1 ? 'question' : 'questions';
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#fffef9'); bg.addColorStop(1, '#f4ecd8');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 14);
    ctx.font = '700 360px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(176,138,62,0.06)'; ctx.fillText('</>', 0, 10);
    ctx.restore();
    ctx.strokeStyle = '#b08a3e'; ctx.lineWidth = 8; ctx.strokeRect(40, 40, W - 80, H - 80);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(176,138,62,0.7)'; ctx.strokeRect(58, 58, W - 116, H - 116);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(28,42,68,0.18)'; ctx.strokeRect(68, 68, W - 136, H - 136);
    [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]].forEach(function (p) {
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#b08a3e'; ctx.fillRect(-9, -9, 18, 18); ctx.restore();
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#1c2a44'; ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('C O D E   S Q U A R E D', W / 2, 128);
    ctx.fillStyle = '#9a7431'; ctx.font = '700 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('CODE SQUARED QUIZ SPRINT', W / 2, 164);
    ctx.strokeStyle = 'rgba(176,138,62,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - 130, 184); ctx.lineTo(W / 2 + 130, 184); ctx.stroke();
    ctx.fillStyle = '#1c2a44'; ctx.font = '600 72px Georgia, "Times New Roman", serif';
    ctx.fillText('Certificate of Completion', W / 2, 282);
    ctx.strokeStyle = '#b08a3e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2 - 230, 320); ctx.lineTo(W / 2 - 18, 320);
    ctx.moveTo(W / 2 + 18, 320); ctx.lineTo(W / 2 + 230, 320); ctx.stroke();
    ctx.save(); ctx.translate(W / 2, 320); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#b08a3e'; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
    ctx.fillStyle = '#5d6470'; ctx.font = 'italic 26px Georgia, "Times New Roman", serif';
    ctx.fillText('This certificate is presented to', W / 2, 390);
    var name = String(cert.name || 'CODE SQUARED learner');
    var fs = 66;
    ctx.font = '600 ' + fs + 'px Georgia, "Times New Roman", serif';
    while (ctx.measureText(name).width > 1080 && fs > 28) {
      fs -= 2;
      ctx.font = '600 ' + fs + 'px Georgia, "Times New Roman", serif';
    }
    ctx.fillStyle = '#142033'; ctx.fillText(name, W / 2, 478);
    var nw = Math.min(1020, Math.max(360, ctx.measureText(name).width + 140));
    ctx.strokeStyle = 'rgba(176,138,62,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - nw / 2, 502); ctx.lineTo(W / 2 + nw / 2, 502); ctx.stroke();
    ctx.fillStyle = '#3c4658'; ctx.font = '24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('for completing the CODE SQUARED Quiz Sprint on ' + dateText, W / 2, 568);
    ctx.fillText('and answering ' + cert.score + ' of ' + cert.answered + ' ' + qWord + ' correctly.', W / 2, 606);
    var scoreText = 'Score: ' + cert.score + ' / ' + cert.answered + ' correct';
    ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
    var pw = ctx.measureText(scoreText).width + 56, ph = 54, px = (W - pw) / 2, py = 642;
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; roundRect(ctx, px, py, pw, ph, 27); ctx.fill();
    ctx.strokeStyle = 'rgba(176,138,62,0.7)'; ctx.lineWidth = 1.5; roundRect(ctx, px, py, pw, ph, 27); ctx.stroke();
    ctx.fillStyle = '#1c2a44'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(scoreText, W / 2, py + ph / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    var left = 168, right = W - 168;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9a7431'; ctx.font = '700 14px "Segoe UI", Arial, sans-serif'; ctx.fillText('ISSUED', left, 888);
    ctx.fillStyle = '#1c2a44'; ctx.font = '26px Georgia, "Times New Roman", serif'; ctx.fillText(issued, left, 924);
    ctx.fillStyle = '#6b7280'; ctx.font = '15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Personal practice record', left, 962);
    ctx.fillText("Based on this browser's quiz attempt", left, 986);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1c2a44'; ctx.font = 'italic 600 34px Georgia, "Times New Roman", serif';
    ctx.fillText('CODE SQUARED', right, 884);
    ctx.strokeStyle = 'rgba(154,116,49,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(right - 330, 902); ctx.lineTo(right, 902); ctx.stroke();
    ctx.fillStyle = '#3c4658'; ctx.font = '600 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Learning platform · Quiz Sprint record', right, 932);
    ctx.fillStyle = '#6b7280'; ctx.font = '14px "Segoe UI", Arial, sans-serif';
    ctx.fillText('codesquared.pages.dev', right, 958);
    var cx = W / 2, cy = 930, rad = 78;
    var sg = ctx.createRadialGradient(cx - 24, cy - 28, 8, cx, cy, rad);
    sg.addColorStop(0, '#fbf0c8'); sg.addColorStop(0.55, '#e6c777'); sg.addColorStop(1, '#b88f3c');
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fillStyle = sg; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#8f6c28'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, rad - 9, 0, Math.PI * 2);
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(91,67,20,0.55)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#5b4314';
    ctx.font = '700 42px Georgia, "Times New Roman", serif'; ctx.fillText('CS', cx - 9, cy - 2);
    ctx.font = '700 23px Georgia, "Times New Roman", serif'; ctx.fillText('2', cx + 24, cy - 16);
    ctx.font = '700 11px "Segoe UI", Arial, sans-serif'; ctx.fillText('QUIZ SPRINT', cx, cy + 30);
    return { canvas: canvas, filename: 'codesquared-quiz-sprint-certificate-' + issued + '.png' };
  }
  function downloadCertificate(cert) {
    var built = drawCertificateCanvas(cert);
    if (!built) return;
    var a = document.createElement('a');
    function save(url, revoke) {
      a.href = url; a.download = built.filename;
      document.body.appendChild(a); a.click(); a.remove();
      if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    }
    if (built.canvas.toBlob) {
      built.canvas.toBlob(function (blob) {
        if (!blob) { save(built.canvas.toDataURL('image/png'), false); return; }
        save(URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      save(built.canvas.toDataURL('image/png'), false);
    }
  }
  function showCertificate(cert) {
    var sec = document.getElementById('quizCertSection');
    var mount = document.getElementById('quizCertMount');
    if (!sec || !mount || !cert) return;
    mount.innerHTML = certHtml(cert);
    sec.hidden = false;
    var downloadBtn = document.getElementById('quizCertDownload');
    var printBtn = document.getElementById('quizCertPrint');
    var closeBtn = document.getElementById('quizCertClose');
    function stopPrint() { document.body.classList.remove('print-quiz-cert'); }
    if (downloadBtn) downloadBtn.addEventListener('click', function () { downloadCertificate(cert); });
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
