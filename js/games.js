/* Quiz sprint game: 60-second quiz built from the CODE SQUARED lesson quizzes.
 * Questions are loaded only for signed-in learners (same gating as lessons);
 * the best score stays in this browser. */
(function () {
  'use strict';

  var BEST_KEY = 'code_squared_quiz_best_v1';
  var CERT_KEY = 'code_squared_quiz_cert_v1';
  var MIN_CERT_QUESTIONS = 5;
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
  var issuedForResult = null;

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
      if (c && c.code && typeof c.holder === 'string' && typeof c.score === 'number' && typeof c.answered === 'number') return c;
    } catch (_) {}
    return null;
  }
  function setCert(cert) {
    try { localStorage.setItem(CERT_KEY, JSON.stringify(cert)); } catch (_) {}
  }
  function parseDate(value) {
    var raw = String(value || '').trim();
    if (!raw) return new Date();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) return new Date(raw.replace(' ', 'T') + 'Z');
    return new Date(raw);
  }
  function formatDate(value) {
    var d = value ? parseDate(value) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
    catch (_) { return d.toISOString().slice(0, 10); }
  }
  function dateCode(value) {
    var d = value ? parseDate(value) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return d.toISOString().slice(0, 10);
  }
  function makeQr(text) {
    try {
      if (typeof window.qrcode !== 'function' || !text) return null;
      var qr = window.qrcode(0, 'M');
      qr.addData(String(text));
      qr.make();
      return qr;
    } catch (_) { return null; }
  }
  function verifyUrlFor(cert) {
    if (cert && cert.verifyUrl) return String(cert.verifyUrl);
    var code = cert && cert.code ? String(cert.code) : '';
    return location.origin + '/verify?code=' + encodeURIComponent(code);
  }
  function qrSvg(verifyUrl, code) {
    var qr = makeQr(verifyUrl);
    if (!qr) return '';
    var n = qr.getModuleCount(), d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" role="img" aria-label="QR code to verify certificate ' + esc(String(code || '')) + '" shape-rendering="crispEdges">' +
      '<rect width="' + n + '" height="' + n + '" fill="#ffffff"/><path d="' + d + '" fill="#142033"/></svg>';
  }
  function certHtml(cert) {
    var issued = dateCode(cert.issuedAt || cert.at);
    var code = String(cert.code || '');
    var holder = String(cert.holder || cert.name || 'CODE SQUARED learner');
    var verifyUrl = verifyUrlFor(cert);
    var qWord = cert.answered === 1 ? 'question' : 'questions';
    var qr = qrSvg(verifyUrl, code);
    return '<div class="quiz-cert" id="quizCertCard">' +
      '<div class="quiz-cert-sheet">' +
      '<header class="quiz-cert-head">' +
      '<div class="quiz-cert-brand"><img src="/favicon.svg" alt="" width="24" height="24" aria-hidden="true"><span>CODE SQUARED</span></div>' +
      '<div class="quiz-cert-verified"><span class="quiz-cert-dot" aria-hidden="true"></span>Verified credential</div>' +
      '</header>' +
      '<div class="quiz-cert-main">' +
      '<p class="quiz-cert-kicker">CODE SQUARED Quiz Sprint</p>' +
      '<h2 id="quizCertTitle">Certificate of Completion</h2>' +
      '<p class="quiz-cert-sub">This certificate is presented to</p>' +
      '<p class="quiz-cert-name">' + esc(holder) + '</p>' +
      '<p class="quiz-cert-body">for completing the CODE SQUARED Quiz Sprint on <strong>' + esc(formatDate(cert.issuedAt || cert.at)) +
      '</strong> and answering <strong>' + cert.score + ' of ' + cert.answered + '</strong> ' + qWord + ' correctly.</p>' +
      '<div class="quiz-cert-stats">' +
      '<div><span>Score</span><strong>' + cert.score + ' / ' + cert.answered + '</strong></div>' +
      '<div><span>Correct</span><strong>' + cert.score + '</strong></div>' +
      '<div><span>Issued</span><strong>' + esc(issued) + '</strong></div>' +
      '</div>' +
      '</div>' +
      '<footer class="quiz-cert-foot">' +
      '<div class="quiz-cert-meta"><span class="quiz-cert-label">Credential ID</span><span class="quiz-cert-code">' + esc(code) + '</span>' +
      '<span class="quiz-cert-note">Verify authenticity at codesquared.pages.dev/verify</span></div>' +
      (qr ? '<div class="quiz-cert-qr">' + qr + '<span>Scan to verify</span></div>' : '') +
      '<div class="quiz-cert-sign"><span class="quiz-cert-sig">CODE SQUARED</span><span class="quiz-cert-sign-label">Learning Platform &#183; Issued to the signed-in account above</span></div>' +
      '</footer>' +
      '</div>' +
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
    var dateText = formatDate(cert.issuedAt || cert.at);
    var issued = dateCode(cert.issuedAt || cert.at);
    var code = String(cert.code || '');
    var qr = makeQr(verifyUrlFor(cert));
    var qWord = cert.answered === 1 ? 'question' : 'questions';
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    var bar = ctx.createLinearGradient(0, 0, W, 0);
    bar.addColorStop(0, '#0f172a'); bar.addColorStop(0.55, '#1d4ed8'); bar.addColorStop(1, '#60a5fa');
    ctx.fillStyle = bar; ctx.fillRect(0, 0, W, 12);
    ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 2; ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.strokeStyle = '#e5eaf2'; ctx.lineWidth = 1; ctx.strokeRect(52, 52, W - 104, H - 104);
    // header brand mark
    ctx.fillStyle = '#2563eb'; roundRect(ctx, 96, 82, 42, 42, 9); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '700 17px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('CS', 113, 104);
    ctx.font = '700 11px "Segoe UI", Arial, sans-serif'; ctx.fillText('2', 131, 95);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#0f172a'; ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
    ctx.fillText('C O D E   S Q U A R E D', 154, 111);
    // verified pill
    var pillText = 'VERIFIED CREDENTIAL';
    ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    var ptw = ctx.measureText(pillText).width, pw = ptw + 52, ph = 38, px = W - 96 - pw, py = 84;
    ctx.fillStyle = '#eff6ff'; roundRect(ctx, px, py, pw, ph, 19); ctx.fill();
    ctx.strokeStyle = '#bfdbfe'; ctx.lineWidth = 1.5; roundRect(ctx, px, py, pw, ph, 19); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + 19, py + 19, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#2563eb'; ctx.fill();
    ctx.fillStyle = '#1d4ed8'; ctx.fillText(pillText, px + 32, py + 23);
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(96, 150); ctx.lineTo(W - 96, 150); ctx.stroke();
    // headline
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2563eb'; ctx.font = '700 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText('CODE SQUARED QUIZ SPRINT', W / 2, 232);
    ctx.fillStyle = '#0f172a'; ctx.font = '600 64px Georgia, "Times New Roman", serif';
    ctx.fillText('Certificate of Completion', W / 2, 316);
    ctx.fillStyle = '#64748b'; ctx.font = '22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('This certificate is presented to', W / 2, 378);
    var name = String(cert.holder || cert.name || 'CODE SQUARED learner');
    var fs = 60;
    ctx.font = '600 ' + fs + 'px Georgia, "Times New Roman", serif';
    while (ctx.measureText(name).width > 1080 && fs > 28) {
      fs -= 2;
      ctx.font = '600 ' + fs + 'px Georgia, "Times New Roman", serif';
    }
    ctx.fillStyle = '#0f172a'; ctx.fillText(name, W / 2, 464);
    var nw = Math.min(1020, Math.max(360, ctx.measureText(name).width + 90));
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - nw / 2, 490); ctx.lineTo(W / 2 + nw / 2, 490); ctx.stroke();
    ctx.fillStyle = '#475569'; ctx.font = '22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('for completing the CODE SQUARED Quiz Sprint on ' + dateText, W / 2, 552);
    ctx.fillText('and answering ' + cert.score + ' of ' + cert.answered + ' ' + qWord + ' correctly.', W / 2, 590);
    // stats strip
    var sw = 570, sh = 74, sx = (W - sw) / 2, sy = 624, cw = sw / 3;
    ctx.fillStyle = '#f8fafc'; roundRect(ctx, sx, sy, sw, sh, 10); ctx.fill();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.5; roundRect(ctx, sx, sy, sw, sh, 10); ctx.stroke();
    for (var i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(sx + cw * i, sy); ctx.lineTo(sx + cw * i, sy + sh); ctx.stroke();
    }
    var cells = [
      ['SCORE', cert.score + ' / ' + cert.answered],
      ['CORRECT', String(cert.score)],
      ['ISSUED', issued]
    ];
    for (var k = 0; k < 3; k++) {
      var mx = sx + cw * k + cw / 2;
      ctx.fillStyle = '#64748b'; ctx.font = '700 11px "Segoe UI", Arial, sans-serif';
      ctx.fillText(cells[k][0], mx, sy + 27);
      ctx.fillStyle = '#0f172a'; ctx.font = '600 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText(cells[k][1], mx, sy + 56);
    }
    // footer divider
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(96, 818); ctx.lineTo(W - 96, 818); ctx.stroke();
    // left credential block
    var left = 104;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b'; ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText('CREDENTIAL ID', left, 872);
    ctx.fillStyle = '#0f172a'; ctx.font = '700 26px "IBM Plex Mono", Consolas, monospace';
    ctx.fillText(code, left, 912);
    ctx.fillStyle = '#64748b'; ctx.font = '15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Verify authenticity at', left, 954);
    ctx.fillStyle = '#2563eb'; ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('codesquared.pages.dev/verify', left, 978);
    // QR block
    if (qr) {
      var qx = 720, qy = 838, qs = 168;
      ctx.fillStyle = '#ffffff'; roundRect(ctx, qx, qy, qs, qs, 8); ctx.fill();
      ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 1.5; roundRect(ctx, qx, qy, qs, qs, 8); ctx.stroke();
      var n = qr.getModuleCount();
      var qcell = Math.max(2, Math.floor((qs - 24) / (n + 8)));
      var total = qcell * (n + 8);
      var ox = qx + (qs - total) / 2 + qcell * 4;
      var oy = qy + (qs - total) / 2 + qcell * 4;
      ctx.fillStyle = '#0f172a';
      for (var rr = 0; rr < n; rr++) {
        for (var cc = 0; cc < n; cc++) {
          if (qr.isDark(rr, cc)) ctx.fillRect(Math.round(ox + cc * qcell), Math.round(oy + rr * qcell), qcell, qcell);
        }
      }
      ctx.textAlign = 'center'; ctx.fillStyle = '#64748b'; ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText('SCAN TO VERIFY', qx + qs / 2, qy + qs + 26);
    }
    // signature block
    var right = W - 104, sigCx = 1336;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a'; ctx.font = '600 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('CODE SQUARED', sigCx, 882);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(1180, 902); ctx.lineTo(right, 902); ctx.stroke();
    ctx.fillStyle = '#64748b'; ctx.font = '14px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Learning Platform', sigCx, 930);
    ctx.fillText('Issued to the signed-in account above', sigCx, 952);
    return { canvas: canvas, filename: 'codesquared-certificate-' + (code || issued) + '.png' };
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
    issuedForResult = null;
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

  function issueCertificate(result, btn) {
    if (issuedForResult) { showCertificate(issuedForResult); return; }
    var statusEl = document.getElementById('quizCertStatus');
    if (statusEl) { statusEl.hidden = true; statusEl.textContent = ''; }
    if (btn) { btn.disabled = true; btn.textContent = 'Issuing certificate…'; }
    var auth = window.CodeSquaredAuth;
    function fail(message) {
      if (btn) { btn.disabled = false; btn.textContent = 'Get certificate'; }
      if (statusEl) { statusEl.hidden = false; statusEl.textContent = message; }
      else if (btn && btn.parentNode) {
        var p = document.createElement('p');
        p.className = 'status err'; p.setAttribute('role', 'status'); p.style.margin = '10px 0 0'; p.textContent = message;
        btn.parentNode.parentNode.appendChild(p);
      }
    }
    if (!auth || typeof auth.api !== 'function') { fail('Sign in again to issue a certificate.'); return; }
    auth.api('/api/quiz-certificate', { method: 'POST', body: { score: result.score, answered: result.answered } })
      .then(function (data) {
        if (!data || !data.certificate || !data.certificate.code) throw new Error('The certificate service did not return a record.');
        issuedForResult = data.certificate;
        setCert(data.certificate);
        if (btn) { btn.disabled = false; btn.textContent = 'View certificate'; }
        showCertificate(data.certificate);
      })
      .catch(function (err) { fail((err && err.message) || 'Could not issue the certificate. Try again.'); });
  }

  function endGame() {
    if (!playing) return;
    playing = false;
    stopTimer();
    var best = getBest();
    if (score > best) { best = score; setBest(best); }
    if (window.CodeSquared && typeof CodeSquared.markActivity === 'function') {
      try { CodeSquared.markActivity(); } catch (_) {}
    }
    var canCert = answered >= MIN_CERT_QUESTIONS;
    var certNote = (!canCert && answered > 0)
      ? '<p class="small muted" style="margin:10px 0 0">Answer at least ' + MIN_CERT_QUESTIONS + ' questions to earn a verifiable certificate.</p>'
      : '';
    var result = { score: score, answered: answered };
    root.innerHTML =
      '<div class="status ok" role="status" style="margin-bottom:6px">Quiz complete. You scored <strong>' + score + '</strong> out of <strong>' + answered + '</strong>.</div>' +
      '<p class="small muted" style="margin:0 0 12px">Best score so far: <strong>' + best + '</strong>.</p>' +
      '<div class="btn-row" style="margin:0"><button class="btn primary" id="quizStartBtn" type="button">Play again</button>' +
      (canCert ? '<button class="btn" id="quizCertBtn" type="button">Get certificate</button>' : '') + '</div>' +
      '<p class="status err" id="quizCertStatus" role="status" aria-live="polite" hidden style="margin:10px 0 0"></p>' +
      certNote +
      (canCert ? '<p class="small muted" style="margin:10px 0 0">Certificates are issued to your account and can be verified by QR code or credential ID at <a class="link" href="/verify">/verify</a>.</p>' : '');
    bindStart();
    var certBtn = document.getElementById('quizCertBtn');
    if (certBtn) {
      certBtn.addEventListener('click', function () {
        if (issuedForResult) { showCertificate(issuedForResult); return; }
        issueCertificate(result, certBtn);
      });
    }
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
