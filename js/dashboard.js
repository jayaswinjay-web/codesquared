/* Dashboard: real data only (guest progress, synced account progress, daily
 * challenge). Nothing here is invented; empty states are labelled. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  var TRACK_NAMES = {
    'python-basics': 'Python Basics', 'c': 'C', 'cpp': 'C++', 'java': 'Java',
    'data-structures': 'Data Structures', 'algorithms': 'Algorithms'
  };
  var LESSON_KEY = 'code_squared_lessons_v1';

  function readLessons() {
    try { return JSON.parse(localStorage.getItem(LESSON_KEY) || '[]') || []; } catch (_) { return []; }
  }

  function loadProgress() {
    return new Promise(function (resolve) {
      var local = (window.CodeSquared && window.CodeSquared.getProgress()) || { solved: {}, xp: 0, streak: 0 };
      var auth = window.CodeSquaredAuth;
      if (!auth) { resolve(local); return; }
      auth.me(true).then(function (res) {
        if (!res || !res.user) { resolve(local); return; }
        auth.loadProgress().then(function (account) {
          var merged = Object.assign({}, local);
          if (account && account.progress) {
            var ap = account.progress;
            var solved = Object.assign({}, local.solved || {}, ap.solved || ap.solved_json || {});
            merged = {
              solved: solved,
              xp: Math.max(Number(local.xp || 0), Number(ap.xp || 0)),
              streak: Math.max(Number(local.streak || 0), Number(ap.streak || 0)),
              source: 'account'
            };
          }
          resolve(merged);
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

  function achievements(progress, lessons) {
    var solvedCount = Object.keys(progress.solved || {}).length;
    var xp = Number(progress.xp || 0);
    var streak = Number(progress.streak || 0);
    var defs = [
      { id: 'first-solve', label: 'First problem solved', ok: solvedCount >= 1 },
      { id: 'ten-solve', label: '10 problems solved', ok: solvedCount >= 10 },
      { id: 'fifty-solve', label: '50 problems solved', ok: solvedCount >= 50 },
      { id: 'hundred-solve', label: '100 problems solved', ok: solvedCount >= 100 },
      { id: 'xp-100', label: '100 XP', ok: xp >= 100 },
      { id: 'xp-500', label: '500 XP', ok: xp >= 500 },
      { id: 'streak-3', label: '3-day streak', ok: streak >= 3 },
      { id: 'streak-7', label: '7-day streak', ok: streak >= 7 },
      { id: 'first-lesson', label: 'First lesson read', ok: lessons.length >= 1 },
      { id: 'track-done', label: '20 lessons in one track', ok: false }
    ];
    return defs;
  }

  function renderBadges(defs) {
    var el = $('badgeGrid');
    if (!el) return;
    el.innerHTML = defs.map(function (d) {
      return '<span class="badge' + (d.ok ? ' earned' : '') + '"><span class="b-dot"></span>' + d.label + '</span>';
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

  function init() {
    var lessons = readLessons();
    var solvedCount = 0;
    loadProgress().then(function (progress) {
      solvedCount = Object.keys(progress.solved || {}).length;
      $('statSolved').textContent = String(solvedCount);
      $('statXp').textContent = String(Number(progress.xp || 0));
      $('statStreak').textContent = String(Number(progress.streak || 0));
      $('statLessons').textContent = String(lessons.length);
      renderBadges(achievements(progress, lessons));

      var auth = window.CodeSquaredAuth;
      if (auth) {
        auth.me().then(function (res) {
          if (res && res.user) {
            var name = res.user.displayName || res.user.username;
            $('dashWelcome').textContent = 'Welcome back, ' + name;
            $('dashSub').textContent = progress.source === 'account'
              ? 'Signed in as ' + name + ' - progress synced across devices.'
              : 'Signed in as ' + name + ' - local progress and account progress shown together.';
          }
        }).catch(function () {});
      }

      Promise.all([
        fetch('/data/problems.json', { headers: { accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }),
        dailyProblem().catch(function () { return null; })
      ]).then(function (res) {
        var problems = res[0] || [];
        var daily = res[1];
        if (daily) {
          $('dailyLine').textContent = daily.title + ' (' + daily.difficulty + ')';
          $('dailyBtn').href = '/practice/' + daily.id;
        } else {
          $('dailyLine').textContent = 'Today\'s problem could not be loaded. Open Compete to try again.';
        }
        var recs = recommended(problems, progress.solved || {});
        $('nextList').innerHTML = recs.length
          ? recs.map(function (p) {
              return '<div class="lesson-row-mini"><a class="link" href="/practice/' + p.id + '">' + p.title + '</a>' +
                '<span class="pill ' + String(p.difficulty).toLowerCase() + '">' + p.difficulty + '</span></div>';
            }).join('')
          : '<p class="small muted" style="margin:0">No problems left to recommend right now.</p>';
      });

      if (lessons.length) {
        var byTrack = {};
        lessons.forEach(function (id) { byTrack[id] = 1; });
        $('recentLessons').innerHTML = '<p class="small muted" style="margin:0 0 8px">Lesson IDs marked read on this device: ' +
          lessons.slice(0, 12).join(', ') + '</p>' +
          '<div class="btn-row"><a class="btn small" href="/learn">Open Learn</a><a class="btn small ghost" href="/certificate">Certificates</a></div>';
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();