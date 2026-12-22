/* Achievements, streaks and certificates.
 * Achievements are computed from real activity (local progress, and the
 * account progress when signed in). Certificates are generated in the browser
 * from lessons actually marked read - nothing is issued automatically.
 */
(function () {
  'use strict';

  var LESSON_KEY = 'code_squared_lessons_v1';

  function readLessons() {
    if (window.CodeSquared && typeof CodeSquared.getLessons === 'function') return CodeSquared.getLessons();
    try { return JSON.parse(localStorage.getItem(LESSON_KEY) || '[]') || []; } catch (_) { return []; }
  }

  function progress() {
    return (window.CodeSquared && window.CodeSquared.getProgress()) || { solved: {}, xp: 0, streak: 0 };
  }

  var TRACKS = [
    { id: 'python-basics', name: 'Python Basics', level: 'Beginner' },
    { id: 'c', name: 'C', level: 'Beginner' },
    { id: 'cpp', name: 'C++', level: 'Intermediate' },
    { id: 'java', name: 'Java', level: 'Intermediate' },
    { id: 'data-structures', name: 'Data Structures', level: 'Intermediate' },
    { id: 'algorithms', name: 'Algorithms', level: 'Advanced' },
    { id: 'csharp', name: 'C#', level: 'Beginner' },
    { id: 'node', name: 'Node.js', level: 'Intermediate' },
    { id: 'react', name: 'React', level: 'Intermediate' },
    { id: 'jts', name: 'JTS GO', level: 'Beginner' }
  ];

  window.CodeSquaredAchievements = {
    readLessons: readLessons,
    progress: progress,
    tracks: TRACKS,
    compute: function () {
      var p = progress();
      var solved = Object.keys(p.solved || {}).length;
      var defs = [
        { id: 'first-solve', label: 'First problem solved', ok: solved >= 1, xp: solved >= 1 ? 10 : 0 },
        { id: 'ten-solve', label: '10 problems solved', ok: solved >= 10 },
        { id: 'fifty-solve', label: '50 problems solved', ok: solved >= 50 },
        { id: 'hundred-solve', label: '100 problems solved', ok: solved >= 100 },
        { id: 'xp-100', label: '100 XP', ok: (p.xp || 0) >= 100 },
        { id: 'xp-500', label: '500 XP', ok: (p.xp || 0) >= 500 },
        { id: 'streak-3', label: '3-day streak', ok: (p.streak || 0) >= 3 },
        { id: 'streak-7', label: '7-day streak', ok: (p.streak || 0) >= 7 },
        { id: 'first-lesson', label: 'First lesson read', ok: readLessons().length >= 1 },
        { id: 'track-complete', label: 'Full track completed', ok: TRACKS.some(function (t) {
          var n = readLessons().filter(function (id) {
            return window.__LESSON_TRACKS && window.__LESSON_TRACKS[id] === t.id;
          }).length;
          return n >= 20;
        }) }
      ];
      return defs;
    },
    loadLessonMap: function () {
      if (window.__LESSON_TRACKS && Object.keys(window.__LESSON_TRACKS).length) return Promise.resolve(window.__LESSON_TRACKS);
      try {
        var cached = JSON.parse(localStorage.getItem('code_squared_lesson_track_map_v1') || 'null');
        if (cached && typeof cached === 'object' && Object.keys(cached).length) {
          window.__LESSON_TRACKS = cached;
          return Promise.resolve(cached);
        }
      } catch (_) {}
      return fetch('/data/lessons.json', { headers: { accept: 'application/json' } }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (lessons) {
        var map = {};
        (lessons || []).forEach(function (l) { if (l && l.id && l.track) map[l.id] = l.track; });
        window.__LESSON_TRACKS = map;
        try { localStorage.setItem('code_squared_lesson_track_map_v1', JSON.stringify(map)); } catch (_) {}
        return map;
      }).catch(function () { return window.__LESSON_TRACKS || {}; });
    },
    /* Certificates require actual lesson completion, recorded locally. */
    canPrintTrack: function (trackId) {
      var map = window.__LESSON_TRACKS || {};
      var count = readLessons().filter(function (id) { return map[id] === trackId; }).length;
      return { ok: count >= 20, count: count, total: 20 };
    }
  };
})();