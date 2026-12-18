/* Compete: deterministic daily challenge, weekly practice contest (local score),
 * and a leaderboard preview. No fake standings or official ratings.
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  var problems = [];
  var CONTEST_KEY = 'code_squared_contest_v1';
  var countdownTimer = null;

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

  // ISO week (Thursday rule), used so the weekly contest is identical for everyone.
  function isoWeek(date) {
    var d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    var week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    var monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - (d.getUTCDay() || 7) + 1);
    return { year: d.getUTCFullYear(), week: week, monday: monday };
  }

  function pill(diff) { return '<span class="pill ' + esc(String(diff).toLowerCase()) + '">' + esc(diff) + '</span>'; }

  function problemLine(p, showStatus) {
    return '<li style="margin-bottom:8px"><a class="link" href="/practice/' + esc(p.id) + '">' + esc(p.title) + '</a> ' +
      pill(p.difficulty) + (showStatus && isSolved(p.id) ? ' <span class="pill easy">Solved</span>' : '') + '</li>';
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

  /* ---------------- weekly practice contest ---------------- */
  function contestProblems(info) {
    var seed = 'weekly:' + info.year + '-w' + info.week;
    var start = hash(seed) % problems.length;
    var step = 7;
    var out = [];
    var i = start;
    while (out.length < Math.min(5, problems.length)) {
      var p = problems[i % problems.length];
      if (out.indexOf(p) === -1) out.push(p);
      i += step;
    }
    return out;
  }

  function getAttempt() {
    try { return JSON.parse(localStorage.getItem(CONTEST_KEY) || 'null'); } catch (_) { return null; }
  }
  function setAttempt(a) {
    try { a ? localStorage.setItem(CONTEST_KEY, JSON.stringify(a)) : localStorage.removeItem(CONTEST_KEY); } catch (_) {}
  }

  function fmtRemaining(ms) {
    if (ms <= 0) return 'ended';
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return (d ? d + 'd ' : '') + String(h).padStart(2, '0') + 'h ' + String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
  }

  function renderWeekly(now) {
    var el = $('weeklyBody');
    var info = isoWeek(now);
    var start = info.monday;
    var end = new Date(start.getTime() + 7 * 86400000);
    var list = contestProblems(info);
    var attempt = getAttempt();
    var joined = attempt && attempt.year === info.year && attempt.week === info.week;
    var label = info.year + ' · week ' + info.week;

    var head = '<p style="margin:0 0 8px"><span class="pill">' + esc(label) + '</span> <span class="pill">Practice mode</span></p>' +
      '<p style="margin:0 0 10px">' + list.length + ' problems · ' + esc(start.toISOString().slice(0, 10)) + ' → ' + esc(end.toISOString().slice(0, 10)) + ' (UTC)</p>' +
      '<p style="margin:0 0 12px">Time left: <strong id="weeklyCountdown">' + esc(fmtRemaining(end - now)) + '</strong></p>';

    if (!joined) {
      el.innerHTML = head +
        '<p style="margin:0 0 12px">Join to start a local attempt. Your score is the number of these problems you solve on this device.</p>' +
        '<div class="btn-row" style="margin:0"><button class="btn primary" id="weeklyJoin" type="button">Join practice contest</button></div>';
      $('weeklyJoin').addEventListener('click', function () {
        setAttempt({ year: info.year, week: info.week, startedAt: new Date().toISOString() });
        renderWeekly(new Date());
      });
    } else {
      var solved = list.filter(function (p) { return isSolved(p.id); }).length;
      var xp = list.reduce(function (n, p) {
        return n + (isSolved(p.id) ? (({ Beginner: 10, Easy: 10, Medium: 20, Hard: 30, Expert: 40 })[p.difficulty] || 10) : 0);
      }, 0);
      el.innerHTML = head +
        '<p style="margin:0 0 10px">Your local score: <strong>' + solved + ' / ' + list.length + ' solved · ' + xp + ' XP</strong></p>' +
        '<ul style="margin:0 0 12px;padding-left:18px">' + list.map(function (p) { return problemLine(p, true); }).join('') + '</ul>' +
        '<div class="btn-row" style="margin:0"><button class="btn" id="weeklyLeave" type="button">Reset attempt</button></div>' +
        '<p class="small muted" style="margin:10px 0 0">Practice scoreboard: your progress only, stored in this browser. No global standings in practice mode.</p>';
      $('weeklyLeave').addEventListener('click', function () {
        if (!window.confirm('Reset this week’s local attempt? Your solved problems stay solved.')) return;
        setAttempt(null);
        renderWeekly(new Date());
      });
    }

    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = setInterval(function () {
      var cd = $('weeklyCountdown');
      if (!cd) { clearInterval(countdownTimer); return; }
      cd.textContent = fmtRemaining(end - Date.now());
    }, 1000);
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
        el.innerHTML = '<p style="margin:0 0 10px">No ranked learners yet. Solve a problem and sync your account to appear here.</p>' +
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
    fetch('/data/problems.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      problems = Array.isArray(data) ? data : [];
      if (!problems.length) throw new Error('No problems available');
      renderDaily(new Date());
      renderWeekly(new Date());
    }).catch(function () {
      fail($('dailyBody'), init);
      fail($('weeklyBody'), init);
    });
    renderLeaderboard();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
