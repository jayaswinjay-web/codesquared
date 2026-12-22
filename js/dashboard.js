/* Dashboard: real data only (guest progress, synced account progress, daily
 * challenge, lesson titles, achievements and activity calendar). Nothing here
 * is invented; empty states are labeled. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function dateKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function lessonsRead() {
    if (window.CodeSquared && typeof CodeSquared.getLessons === 'function') return CodeSquared.getLessons();
    try { return JSON.parse(localStorage.getItem('code_squared_lessons_v1') || '[]') || []; } catch (_) { return []; }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function loadProgress() {
    return new Promise(function (resolve) {
      var local = (window.CodeSquared && window.CodeSquared.getProgress()) || { solved: {}, xp: 0, streak: 0 };
      var auth = window.CodeSquaredAuth;
      if (!auth) { resolve(local); return; }
      auth.me(true).then(function (res) {
        if (!res || !res.user) { resolve(local); return; }
        auth.loadProgress().then(function (account) {
          if (account && account.progress && window.CodeSquared) {
            CodeSquared.mergeAccountProgress(account.progress);
            CodeSquared.mergeLessons(account.progress.lessons || []);
          }
          resolve(window.CodeSquared ? CodeSquared.getProgress() : local);
        }).catch(function () { resolve(local); });
      }).catch(function () { resolve(local); });
    });
  }

  function dailyProblem() {
    return fetch('/data/problems.json', { headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) {
        if (!Array.isArray(list) || !list.length) throw new Error('empty');
        var key = new Date().toISOString().slice(0, 10);
        var h = 2166136261;
        for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
        return list[h % list.length];
      });
  }

  function lessonIndex(lessons) {
    var byId = {};
    var perTrack = {};
    (Array.isArray(lessons) ? lessons : []).forEach(function (l) {
      if (!l || !l.id) return;
      perTrack[l.track] = (perTrack[l.track] || 0) + 1;
      byId[l.id] = { title: l.title, track: l.track, number: perTrack[l.track], minutes: l.minutes || 15 };
    });
    return { byId: byId, totals: perTrack };
  }

  function achievements(progress, read, index) {
    var solvedCount = Object.keys(progress.solved || {}).length;
    var xp = Number(progress.xp || 0);
    var streak = Number(progress.streak || 0);
    var trackComplete = Object.keys(index.totals).some(function (track) {
      var total = index.totals[track] || 0;
      if (!total) return false;
      var done = read.filter(function (id) { var l = index.byId[id]; return l && l.track === track; }).length;
      return done >= total;
    });
    var defs = [
      { id: 'first-solve', label: 'First problem solved', ok: solvedCount >= 1 },
      { id: 'ten-solve', label: '10 problems solved', ok: solvedCount >= 10 },
      { id: 'fifty-solve', label: '50 problems solved', ok: solvedCount >= 50 },
      { id: 'hundred-solve', label: '100 problems solved', ok: solvedCount >= 100 },
      { id: 'xp-100', label: '100 XP', ok: xp >= 100 },
      { id: 'xp-500', label: '500 XP', ok: xp >= 500 },
      { id: 'streak-3', label: '3-day streak', ok: streak >= 3 },
      { id: 'streak-7', label: '7-day streak', ok: streak >= 7 },
      { id: 'first-lesson', label: 'First lesson read', ok: read.length >= 1 },
      { id: 'track-done', label: 'Full track completed', ok: trackComplete }
    ];
    return defs;
  }

  function renderBadges(defs) {
    var el = $('badgeGrid');
    if (!el) return;
    el.innerHTML = defs.map(function (d) {
      return '<span class="badge' + (d.ok ? ' earned' : '') + '"><span class="b-dot"></span>' + esc(d.label) + '</span>';
    }).join('');
  }

  function recommended(problems, solved) {
    return problems.filter(function (p) { return !solved[p.id]; })
      .sort(function (a, b) {
        var order = { Beginner: 0, Easy: 1, Medium: 2, Hard: 3, Expert: 4 };
        return (order[a.difficulty] || 9) - (order[b.difficulty] || 9);
      })
      .slice(0, 5);
  }

  function renderHeatmap(activity) {
    var el = $('activityHeatmap');
    var summary = $('activitySummary');
    if (!el) return;
    var act = activity && typeof activity === 'object' ? activity : {};
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    // 16 columns of weeks ending on the current week's Saturday.
    var endOfWeek = new Date(today);
    endOfWeek.setDate(endOfWeek.getDate() + (6 - endOfWeek.getDay()));
    var start = new Date(endOfWeek);
    start.setDate(start.getDate() - (16 * 7 - 1));
    var cells = [];
    var activeDays = 0;
    var totalActions = 0;
    var rangeStart = null;
    var rangeEnd = null;
    for (var d = new Date(start); d <= endOfWeek; d.setDate(d.getDate() + 1)) {
      var key = dateKey(d);
      var future = d > today;
      var count = future ? 0 : Math.max(0, Number(act[key] || 0));
      if (!future) {
        if (!rangeStart) rangeStart = key;
        rangeEnd = key;
        if (count > 0) { activeDays += 1; totalActions += count; }
      }
      var level = future ? 'future' : (count <= 0 ? 'l0' : count === 1 ? 'l1' : count <= 3 ? 'l2' : count <= 7 ? 'l3' : 'l4');
      cells.push('<span class="heat-cell ' + level + '" aria-hidden="true"></span>');
    }
    el.innerHTML = cells.join('');
    var text = activeDays
      ? 'Active on ' + activeDays + ' day' + (activeDays === 1 ? '' : 's') + ' in the last 16 weeks with ' + totalActions + ' recorded action' + (totalActions === 1 ? '' : 's') + '.'
      : 'No recorded activity yet. Solve a problem, run code or submit a solution to start the calendar.';
    if (summary) summary.textContent = text;
    el.setAttribute('aria-label', 'Activity calendar for the last 16 weeks. ' + text);
  }

  function init() {
    var read = lessonsRead();
    loadProgress().then(function (progress) {
      read = lessonsRead();
      $('statSolved').textContent = String(Object.keys(progress.solved || {}).length);
      $('statXp').textContent = String(Number(progress.xp || 0));
      $('statStreak').textContent = String(Number(progress.streak || 0));
      $('statLessons').textContent = String(read.length);
      renderHeatmap(progress.activity || {});
      renderBadges(achievements(progress, read, { byId: {}, totals: {} }));

      var auth = window.CodeSquaredAuth;
      if (auth) {
        auth.me().then(function (res) {
          if (res && res.user) {
            var name = res.user.displayName || res.user.username;
            $('dashWelcome').textContent = 'Welcome back, ' + name;
            $('dashSub').textContent = 'Signed in as ' + name + ' - verified progress, lessons and notes sync with your account.';
          }
        }).catch(function () {});
      }

      Promise.all([
        fetch('/data/problems.json', { headers: { accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
        dailyProblem().catch(function () { return null; }),
        fetch('/data/lessons.json', { headers: { accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
      ]).then(function (res) {
        var problems = res[0] || [];
        var daily = res[1];
        var lessons = res[2] || [];
        var index = lessonIndex(lessons);
        if (daily) {
          $('dailyLine').textContent = daily.title + ' (' + daily.difficulty + ')';
          $('dailyBtn').href = '/practice/' + daily.id;
        } else {
          $('dailyLine').textContent = 'Today\'s problem could not be loaded. Open Compete to try again.';
        }
        renderBadges(achievements(progress, read, index));
        var recs = recommended(problems, progress.solved || {});
        $('nextList').innerHTML = recs.length
          ? recs.map(function (p) {
              return '<div class="lesson-row-mini"><a class="link" href="/practice/' + p.id + '">' + esc(p.title) + '</a>' +
                '<span class="pill ' + String(p.difficulty).toLowerCase() + '">' + esc(p.difficulty) + '</span></div>';
            }).join('') + '<p class="small muted" style="margin:10px 0 0"><a class="link" href="/practice#practiceSheets">Browse practice sheets</a></p>'
          : '<p class="small muted" style="margin:0">No problems left to recommend right now. <a class="link" href="/practice#practiceSheets">Browse practice sheets</a></p>';

        var recent = read.slice().reverse().map(function (id) { return index.byId[id]; }).filter(Boolean).slice(0, 6);
        if (recent.length) {
          $('recentLessons').innerHTML = recent.map(function (l) {
            return '<div class="lesson-row-mini"><a class="link" href="/learn/' + encodeURIComponent(l.track) + '/lesson-' + l.number + '">' + esc(l.title) + '</a>' +
              '<span class="small muted">' + esc(l.track.replace(/-/g, ' ')) + ' · lesson ' + l.number + '</span></div>';
          }).join('') + '<div class="btn-row" style="margin-top:12px"><a class="btn small" href="/learn">Open Learn</a><a class="btn small ghost" href="/profile#submissions">Submissions</a></div>';
        } else {
          $('recentLessons').innerHTML = '<p class="small muted" style="margin:0 0 10px">No lessons marked read yet. Open a course and mark a lesson read to see it here.</p>' +
            '<div class="btn-row"><a class="btn small" href="/learn">Open Learn</a><a class="btn small ghost" href="/certificate">Certificates</a></div>';
        }
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
