/* Daily challenge, server-rated weekly contest and a server-verified leaderboard preview. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  var problems = [];
  var countdownTimer = null;
  var attemptExpiredReload = false;

  function progress() { return window.CodeSquared ? CodeSquared.getProgress() : { solved: {}, streak: 0 }; }
  function isSolved(id) { return window.CodeSquared ? CodeSquared.isSolved(id) : false; }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function utcDateKey(d) { return d.toISOString().slice(0, 10); }
  function pill(diff) { return '<span class="pill ' + esc(String(diff).toLowerCase()) + '">' + esc(diff) + '</span>'; }
  function parseSqlUtc(value) { return new Date(String(value || '').replace(' ', 'T') + 'Z'); }
  function fmtRemaining(ms) {
    if (ms <= 0) return 'ended';
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return (d ? d + 'd ' : '') + String(h).padStart(2, '0') + 'h ' + String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
  }

  /* ---------------- daily challenge ---------------- */
  function renderDaily(now) {
    var el = $('dailyBody');
    var key = utcDateKey(now);
    var p = problems[hash('daily:' + key) % problems.length];
    var pgr = progress();
    var done = isSolved(p.id);
    el.innerHTML =
      '<p style="margin:0 0 10px"><span class="pill">' + esc(key) + ' (UTC)</span> ' + (done ? '<span class="pill easy">Completed</span>' : '<span class="pill">Not solved yet</span>') + '</p>' +
      '<h4 style="margin:0 0 8px;font-size:18px"><a class="link" href="/practice/' + esc(p.id) + '">' + esc(p.title) + '</a></h4>' +
      '<div class="meta" style="margin:0 0 10px">' + pill(p.difficulty) + (p.topics || []).map(function (t) { return '<span class="pill">' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<p style="margin:0 0 12px">Today’s problem is chosen deterministically from the date, so every learner gets the same one. Solve it to keep your streak going.</p>' +
      '<div class="btn-row" style="margin:0 0 12px"><a class="btn primary" href="/practice/' + esc(p.id) + '">' + (done ? 'Review problem' : 'Open today’s problem') + '</a></div>' +
      '<p class="small muted" style="margin:0">Current streak: <strong>' + esc(pgr.streak || 0) + ' day' + ((pgr.streak || 0) === 1 ? '' : 's') + '</strong> · Solved problems: ' + esc(Object.keys(pgr.solved || {}).length) + '</p>';
  }

  /* ---------------- rated weekly contest ---------------- */
  function problemRows(list, showSolved) {
    return '<ul style="margin:0 0 12px;padding-left:18px">' + list.map(function (p) {
      return '<li style="margin-bottom:8px"><a class="link" href="/practice/' + esc(p.id) + '">' + esc(p.title) + '</a> ' +
        pill(p.difficulty) + ' <span class="pill">' + esc(p.points) + ' pts</span>' +
        (showSolved && isSolved(p.id) ? ' <span class="pill easy">Solved</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  function standingsTable(view) {
    var rows = (view.standings || []).slice(0, 10);
    if (!rows.length) return '<p class="small muted" style="margin:12px 0 0">No finalized attempts yet this week. Finish an attempt to appear here.</p>';
    return '<h4 style="margin:16px 0 8px;font-size:16px">This week’s standings</h4>' +
      '<div class="table-wrap"><table style="min-width:0"><thead><tr><th>#</th><th>Learner</th><th>Score</th><th>Solved</th><th>Rating</th><th>Badge</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + r.rank + '</td><td>' + esc(r.displayName) + ' <span class="small muted">@' + esc(r.username) + '</span></td>' +
          '<td>' + esc(r.score) + '</td><td>' + esc(r.solvedCount) + '</td>' +
          '<td>' + (r.ratingAfter == null ? '—' : esc(r.ratingAfter) + (r.ratingDelta == null ? '' : ' <span class="small muted">(' + (r.ratingDelta >= 0 ? '+' : '') + esc(r.ratingDelta) + ')</span>')) + '</td>' +
          '<td>' + (r.badge ? '<span class="pill easy">' + esc(r.badge) + '</span>' : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function ratingsTable(view) {
    var rows = view.ratings || [];
    if (!rows.length) return '';
    return '<h4 style="margin:16px 0 8px;font-size:16px">Top practice ratings</h4>' +
      '<div class="table-wrap"><table style="min-width:0"><thead><tr><th>#</th><th>Learner</th><th>Rating</th><th>Peak</th><th>Contests</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + r.rank + '</td><td>' + esc(r.displayName) + ' <span class="small muted">@' + esc(r.username) + '</span></td>' +
          '<td>' + esc(r.rating) + '</td><td>' + esc(r.peakRating) + '</td><td>' + esc(r.contestsPlayed) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderWeekly(view) {
    var el = $('weeklyBody');
    if (!el) return;
    var info = view.contest;
    var endsAt = parseSqlUtc(info.endsAt);
    var attempt = view.myAttempt;
    var head = '<p style="margin:0 0 8px"><span class="pill">' + esc(info.label) + '</span> <span class="pill">Rated practice</span></p>' +
      '<p style="margin:0 0 8px">' + info.problems.length + ' problems · max ' + esc(info.maxScore) + ' pts · one ' + esc(info.durationMinutes) + '-minute attempt · ' +
      esc(info.startsAt.slice(0, 10)) + ' → ' + esc(info.endsAt.slice(0, 10)) + ' (UTC)</p>' +
      '<p style="margin:0 0 10px">Time left this week: <strong id="weeklyCountdown">' + esc(fmtRemaining(endsAt.getTime() - Date.now())) + '</strong></p>';
    var ratingLine = '';
    if (view.signedIn) {
      ratingLine = view.myRating
        ? '<p class="small muted" style="margin:0 0 10px">Your practice rating: <strong>' + esc(view.myRating.rating) + '</strong> (peak ' + esc(view.myRating.peakRating) + ' · ' + esc(view.myRating.contestsPlayed) + ' contest' + (view.myRating.contestsPlayed === 1 ? '' : 's') + ' played).</p>'
        : '<p class="small muted" style="margin:0 0 10px">Your practice rating: unrated (starts at 1200 after your first finished attempt).</p>';
    }

    var body = '';
    if (!view.signedIn) {
      body = '<p style="margin:0 0 12px">Sign in to enter this week’s rated practice contest. Your attempt lasts up to ' + esc(info.durationMinutes) + ' minutes; accepted verified submissions during the attempt set your score and practice rating.</p>' +
        problemRows(info.problems, false) +
        '<div class="btn-row" style="margin:0"><a class="btn primary" href="/login?next=%2Fcompete">Sign in to enter</a></div>';
    } else if (!attempt) {
      body = '<p style="margin:0 0 12px">One attempt per week. Start when you are ready: the ' + esc(info.durationMinutes) + '-minute timer begins immediately. Only accepted submissions made during your attempt count toward your score. Top 3 finishers earn digital Gold, Silver or Bronze badges; no cash prizes.</p>' +
        problemRows(info.problems, false) +
        '<div class="btn-row" style="margin:0"><button class="btn primary" id="weeklyStart" type="button">Start ' + esc(info.durationMinutes) + '-minute attempt</button><span id="weeklyMsg" class="status" role="status" aria-live="polite"></span></div>';
    } else if (attempt.active) {
      var attemptEnd = parseSqlUtc(attempt.endsAt);
      body = '<p style="margin:0 0 8px">Attempt in progress — time left: <strong id="attemptCountdown">' + esc(fmtRemaining(attemptEnd.getTime() - Date.now())) + '</strong></p>' +
        '<p style="margin:0 0 10px">Live score: <strong>' + esc(attempt.score) + ' / ' + esc(attempt.maxScore) + '</strong> · solved ' + esc(attempt.solvedCount) + ' of ' + info.problems.length + '</p>' +
        '<p class="small muted" style="margin:0 0 10px">Open a problem, submit your solution for verification, then refresh this score. Submissions accepted before the attempt ends count automatically; your rating updates when you finish or when time runs out.</p>' +
        problemRows(info.problems, true) +
        '<div class="btn-row" style="margin:0"><a class="btn primary" href="/practice/' + esc((info.problems.find(function (p) { return !isSolved(p.id); }) || info.problems[0]).id) + '">Open next problem</a>' +
        '<button class="btn" id="weeklyRefresh" type="button">Refresh score</button>' +
        '<button class="btn ghost" id="weeklyFinish" type="button">Finish attempt</button></div>' +
        '<p id="weeklyMsg" class="status" role="status" aria-live="polite" style="margin:8px 0 0"></p>';
    } else {
      var delta = attempt.ratingDelta == null ? 0 : attempt.ratingDelta;
      body = '<p style="margin:0 0 8px">Attempt finished: <strong>' + esc(attempt.score) + ' / ' + esc(attempt.maxScore) + '</strong> points · solved ' + esc(attempt.solvedCount) + ' of ' + info.problems.length + '.</p>' +
        (attempt.ratingAfter != null
          ? '<p style="margin:0 0 10px">Practice rating: <strong>' + esc(attempt.ratingBefore) + ' → ' + esc(attempt.ratingAfter) + '</strong> (' + (delta >= 0 ? '+' : '') + esc(delta) + ')</p>'
          : '') +
        '<p class="small muted" style="margin:0 0 10px">You have used your one attempt for this week. Come back next week for a fresh set.</p>' +
        problemRows(info.problems, true) +
        '<div class="btn-row" style="margin:0"><a class="btn primary" href="/practice">Keep practicing</a></div>';
    }

    el.innerHTML = head + ratingLine + body + standingsTable(view) + ratingsTable(view);

    var startBtn = $('weeklyStart');
    if (startBtn) startBtn.addEventListener('click', function () {
      startBtn.disabled = true;
      var msg = $('weeklyMsg'); if (msg) { msg.className = 'status'; msg.textContent = 'Starting attempt…'; }
      window.CodeSquaredAuth.api('/api/contests/start', { method: 'POST', body: {} })
        .then(function (data) { renderWeekly(data); })
        .catch(function (err) {
          startBtn.disabled = false;
          if (msg) { msg.className = 'status err'; msg.textContent = (err && err.message) || 'Could not start the attempt.'; }
        });
    });
    var refreshBtn = $('weeklyRefresh');
    if (refreshBtn) refreshBtn.addEventListener('click', function () { loadContest(); });
    var finishBtn = $('weeklyFinish');
    if (finishBtn) finishBtn.addEventListener('click', function () {
      if (!window.confirm('Finish this week’s attempt now? Your score is final and you cannot restart it.')) return;
      finishBtn.disabled = true;
      var msg = $('weeklyMsg'); if (msg) { msg.className = 'status'; msg.textContent = 'Finalizing attempt…'; }
      window.CodeSquaredAuth.api('/api/contests/finish', { method: 'POST', body: {} })
        .then(function (data) { renderWeekly(data); })
        .catch(function (err) {
          finishBtn.disabled = false;
          if (msg) { msg.className = 'status err'; msg.textContent = (err && err.message) || 'Could not finish the attempt.'; }
        });
    });

    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = setInterval(function () {
      var weekCd = $('weeklyCountdown');
      if (weekCd) weekCd.textContent = fmtRemaining(endsAt.getTime() - Date.now());
      var attemptCd = $('attemptCountdown');
      if (attemptCd && attempt && attempt.active) {
        var attemptEnd = parseSqlUtc(attempt.endsAt);
        var remaining = attemptEnd.getTime() - Date.now();
        attemptCd.textContent = fmtRemaining(remaining);
        if (remaining <= 0 && !attemptExpiredReload) {
          attemptExpiredReload = true;
          setTimeout(loadContest, 500);
        }
      }
      if (!document.getElementById('weeklyCountdown')) { clearInterval(countdownTimer); countdownTimer = null; }
    }, 1000);
  }

  function loadContest() {
    var el = $('weeklyBody');
    if (!el) return;
    attemptExpiredReload = false;
    fetch('/api/contests/current', { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) { renderWeekly(data); })
      .catch(function () {
        el.innerHTML = '<p style="margin:0 0 10px">Could not load the contest. Check your connection and try again.</p>' +
          '<div class="btn-row" style="margin:0"><button class="btn" id="weeklyRetryBtn" type="button">Retry</button></div>';
        $('weeklyRetryBtn').addEventListener('click', loadContest);
      });
  }

  /* ---------------- leaderboard preview ---------------- */
  async function renderLeaderboard() {
    var el = $('lbBody');
    try {
      var res = await fetch('/api/leaderboard', { headers: { accept: 'application/json' }, cache: 'no-store' });
      var data = await res.json();
      if (!res.ok || data.ok === false) throw new Error((data && data.error) || ('HTTP ' + res.status));
      var rows = (data.leaderboard || []).slice(0, 10);
      if (!rows.length) {
        el.innerHTML = '<p style="margin:0 0 10px">No verified solves yet. Submit an accepted solution to appear here.</p>' +
          '<div class="btn-row" style="margin:0"><a class="btn" href="/leaderboard">Open leaderboard</a></div>';
        return;
      }
      el.innerHTML = '<table style="min-width:0"><thead><tr><th>#</th><th>Learner</th><th>XP</th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.display_name || r.username) + '</td><td>' + esc(r.xp || 0) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="btn-row" style="margin:12px 0 0"><a class="btn" href="/leaderboard">Full leaderboard</a></div>';
    } catch (err) {
      el.innerHTML = '<p style="margin:0 0 10px">Leaderboard is unavailable right now. Practice still works.</p>' +
        '<div class="btn-row" style="margin:0"><button class="btn" id="lbRetryBtn" type="button">Retry</button><a class="btn" href="/leaderboard">Open leaderboard</a></div>';
      $('lbRetryBtn').addEventListener('click', renderLeaderboard);
    }
  }

  function fail(el, retry) {
    el.innerHTML = '<p style="margin:0 0 10px">Could not load problems. Check your connection and try again.</p>' +
      '<div class="btn-row" style="margin:0"><button class="btn" type="button">Retry</button></div>';
    el.querySelector('button').addEventListener('click', retry);
  }

  function init() {
    fetch('/api/preview/problems').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      problems = Array.isArray(data) ? data : [];
      if (!problems.length) throw new Error('No problems available');
      renderDaily(new Date());
    }).catch(function () {
      fail($('dailyBody'), init);
    });
    loadContest();
    renderLeaderboard();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
