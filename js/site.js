(function () {
  'use strict';

  var PLAYGROUND_URL = 'https://playgroundofcodesquared.pages.dev/editor';
  var NAV = [
    { href: '/', label: 'Home', match: 'home' },
    { href: '/practice', label: 'Practice', match: 'practice' },
    { href: '/learn', label: 'Learn', match: 'learn' },
    { href: '/pricing', label: 'Pricing', match: 'pricing' },
    { href: '/compete', label: 'Compete', match: 'compete' },
    { href: '/leaderboard', label: 'Leaderboard', match: 'leaderboard' },
    { href: '/interview', label: 'Interview', match: 'interview' },
    { href: '/community', label: 'Community', match: 'community' }
  ];

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function currentRoute() {
    var p = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/i, '').toLowerCase();
    if (!p || p === 'index') return 'home';
    return p;
  }

  function playgroundUrl(lang) {
    return PLAYGROUND_URL + (lang ? ('?lang=' + encodeURIComponent(String(lang))) : '');
  }

  function renderNav(active) {
    var el = document.getElementById('site-nav');
    if (!el) return;
    // Application pages render their own shell (js/app-shell.js).
    if (document.body && document.body.getAttribute && (document.documentElement.getAttribute('data-section') || document.body.getAttribute('data-app'))) return;
    var cur = active || currentRoute();
    el.innerHTML = '' +
      '<header class="site-topbar" id="siteTopbar">' +
        '<div class="site-topbar-inner">' +
          '<a class="brand" href="/" aria-label="CODE SQUARED home">' +
            '<span class="brand-lockup">' +
              '<img class="brand-mark" src="/favicon.svg" alt="" width="38" height="38" aria-hidden="true">' +
              '<span class="brand-text">' +
                '<span class="brand-line-1">CODE SQUARED</span>' +
              '</span>' +
            '</span>' +
          '</a>' +
          '<button type="button" class="site-menu-btn" id="siteMenuBtn" aria-expanded="false" aria-controls="siteMainNav" aria-label="Open navigation menu"><span class="site-menu-bars" aria-hidden="true"></span>Menu</button>' +
          '<nav class="main-nav" id="siteMainNav" aria-label="Primary">' +
            NAV.map(function (item) {
              var on = !item.external && cur === item.match;
              var attrs = on ? ' class="active" aria-current="page"' : '';
              if (item.external) attrs += ' rel="noopener"';
              return '<a href="' + item.href + '"' + attrs + '>' + escapeHtml(item.label) + '</a>';
            }).join('') +
            '<a class="nav-cta" href="' + PLAYGROUND_URL + '" target="_blank" rel="noopener">Open compiler</a>' +
            '<span id="nav-auth" class="nav-auth"><a class="nav-signin" href="/login">Sign in</a></span>' +
          '</nav>' +
        '</div>' +
      '</header>';
    var header = el.querySelector('.site-topbar');
    var menuBtn = document.getElementById('siteMenuBtn');
    var navEl = document.getElementById('siteMainNav');
    function setNavOpen(open) {
      if (!header || !menuBtn) return;
      header.classList.toggle('nav-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      if (open && navEl) {
        var first = navEl.querySelector('a');
        if (first) first.focus();
      }
    }
    if (menuBtn) menuBtn.addEventListener('click', function () {
      setNavOpen(!header.classList.contains('nav-open'));
    });
    if (navEl) navEl.addEventListener('click', function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest('a')) setNavOpen(false);
    });
    document.addEventListener('keydown', function (ev) {
      if ((ev.key === 'Escape' || ev.key === 'Esc') && header && header.classList.contains('nav-open')) {
        setNavOpen(false);
        if (menuBtn) menuBtn.focus();
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1279 && header && header.classList.contains('nav-open')) setNavOpen(false);
    });
    updateAuthUI();
  }

  var sessionPromise = null;
  function getSession(force) {
    var auth = window.CodeSquaredAuth;
    if (auth && typeof auth.me === 'function') return auth.me(force);
    if (!force && sessionPromise) return sessionPromise;
    sessionPromise = fetch('/api/me', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (d) { return { ok: true, user: d && d.user ? d.user : null }; })
      .catch(function () { return { ok: false, user: null }; });
    return sessionPromise;
  }

  function roleConsole(user) {
    if (!user) return null;
    if (user.role === 'superadmin' || user.role === 'org_admin') return { href: '/admin', label: 'Admin' };
    if (user.role === 'instructor') return { href: '/institution', label: 'Teacher panel' };
    return { href: '/institution', label: 'Student panel' };
  }

  function updateAuthUI(userOverride) {
    var slot = document.getElementById('nav-auth');
    if (!slot) return;
    var render = function (user) {
      if (!user) {
        slot.innerHTML = '<a class="nav-signin" href="/login">Sign in</a>' +
          '<a class="nav-signup" href="/login?mode=register">Sign up</a>';
        return;
      }
      var con = roleConsole(user);
      var bits = [];
      if (con) bits.push('<a class="nav-console" href="' + con.href + '">' + escapeHtml(con.label) + '</a>');
      bits.push('<a class="nav-user" href="/profile" title="' + escapeHtml(user.email || '') + '">@' + escapeHtml(user.username) + '</a>');
      bits.push('<button type="button" class="nav-signout" id="navSignoutBtn">Sign out</button>');
      slot.innerHTML = bits.join('');
      var btn = document.getElementById('navSignoutBtn');
      if (btn) btn.addEventListener('click', async function () {
        btn.disabled = true;
        try {
          if (window.CodeSquaredAuth) await window.CodeSquaredAuth.logout();
          else await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' });
        } catch (_) { /* ignore */ }
        render(null);
        if (location.pathname.indexOf('/admin') === 0 || location.pathname.indexOf('/institution') === 0) location.href = '/';
      });
    };
    if (userOverride !== undefined) { render(userOverride); return; }
    getSession().then(function (res) { render(res && res.user ? res.user : null); });
  }

  function storeGet(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  var PROGRESS_KEY = 'code_squared_progress_v1';
  var LESSONS_KEY = 'code_squared_lessons_v1';
  function getProgress() {
    var p = storeGet(PROGRESS_KEY, null);
    if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
    if (!p.solved || typeof p.solved !== 'object') p.solved = {};
    if (!p.bookmarks || typeof p.bookmarks !== 'object') p.bookmarks = {};
    if (!p.notes || typeof p.notes !== 'object' || Array.isArray(p.notes)) p.notes = {};
    if (!Array.isArray(p.submissions)) p.submissions = [];
    if (!p.activity || typeof p.activity !== 'object' || Array.isArray(p.activity)) p.activity = {};
    p.xp = Number(p.xp || 0);
    p.streak = Number(p.streak || 0);
    return p;
  }
  function saveProgress(p) { storeSet(PROGRESS_KEY, p); }
  function getLessons() {
    var list = storeGet(LESSONS_KEY, []);
    return Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string' && /^l\d{2,3}$/.test(x); }) : [];
  }
  function saveLessons(list) { storeSet(LESSONS_KEY, Array.isArray(list) ? list : []); }
  function mergeLessons(incoming) {
    var out = getLessons();
    (Array.isArray(incoming) ? incoming : []).forEach(function (id) {
      if (typeof id === 'string' && /^l\d{2,3}$/.test(id) && out.indexOf(id) === -1) out.push(id);
    });
    saveLessons(out);
    return out;
  }
  function setNote(problemId, text) {
    if (!problemId) return {};
    var p = getProgress();
    if (text == null || !String(text).trim()) delete p.notes[problemId];
    else p.notes[problemId] = String(text).slice(0, 4000);
    saveProgress(p);
    return p.notes;
  }
  function mergeAccountProgress(server) {
    if (!server || typeof server !== 'object') return getProgress();
    var p = getProgress();
    p.solved = Object.assign({}, p.solved || {}, server.solved || {});
    p.bookmarks = Object.assign({}, server.bookmarks || {}, p.bookmarks || {});
    p.notes = Object.assign({}, server.notes || {}, p.notes || {});
    var activity = Object.assign({}, server.activity || {});
    Object.keys(p.activity || {}).forEach(function (k) {
      activity[k] = Math.max(Number(activity[k] || 0), Number(p.activity[k] || 0));
    });
    p.activity = activity;
    p.xp = Math.max(Number(p.xp || 0), Number(server.xp || 0));
    p.streak = Math.max(Number(p.streak || 0), Number(server.streak || 0));
    if (server.lastActiveDay && (!p.lastActiveDay || server.lastActiveDay > p.lastActiveDay)) p.lastActiveDay = server.lastActiveDay;
    saveProgress(p);
    return p;
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function markActivity() {
    var p = getProgress();
    var t = todayKey();
    p.activity = p.activity || {};
    p.activity[t] = (p.activity[t] || 0) + 1;
    if (p.lastActiveDay !== t) {
      var y = new Date(); y.setDate(y.getDate() - 1);
      var yk = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
      p.streak = (p.lastActiveDay === yk) ? (p.streak || 0) + 1 : 1;
      p.lastActiveDay = t;
    }
    saveProgress(p);
    return p;
  }
  function markSolved(problemId, meta) {
    var p = markActivity();
    if (!p.solved[problemId]) {
      p.solved[problemId] = { solvedAt: new Date().toISOString(), difficulty: (meta && meta.difficulty) || 'Easy', title: (meta && meta.title) || problemId };
      var xp = ({ Beginner: 10, Easy: 10, Medium: 20, Hard: 30, Expert: 40 })[(meta && meta.difficulty) || 'Easy'] || 10;
      p.xp = (p.xp || 0) + xp;
      saveProgress(p);
    }
    return p;
  }
  function addSubmission(entry) {
    markActivity();
    var p = getProgress();
    p.submissions = p.submissions || [];
    p.submissions.unshift(Object.assign({ at: new Date().toISOString() }, entry));
    if (p.submissions.length > 100) p.submissions = p.submissions.slice(0, 100);
    saveProgress(p);
    return p;
  }
  function toggleBookmark(problemId) {
    var p = getProgress();
    p.bookmarks = p.bookmarks || {};
    if (p.bookmarks[problemId]) delete p.bookmarks[problemId]; else p.bookmarks[problemId] = true;
    saveProgress(p);
    return !!p.bookmarks[problemId];
  }
  function isSolved(problemId) { return !!getProgress().solved[problemId]; }
  function isBookmarked(problemId) { return !!getProgress().bookmarks[problemId]; }

  window.CodeSquared = {
    PLAYGROUND_URL: PLAYGROUND_URL,
    playgroundUrl: playgroundUrl,
    renderNav: renderNav,
    updateAuthUI: updateAuthUI,
    getSession: getSession,
    escapeHtml: escapeHtml,
    getProgress: getProgress,
    saveProgress: saveProgress,
    mergeAccountProgress: mergeAccountProgress,
    getLessons: getLessons,
    saveLessons: saveLessons,
    mergeLessons: mergeLessons,
    setNote: setNote,
    markActivity: markActivity,
    markSolved: markSolved,
    addSubmission: addSubmission,
    toggleBookmark: toggleBookmark,
    isSolved: isSolved,
    isBookmarked: isBookmarked,
    storeGet: storeGet,
    storeSet: storeSet,
    todayKey: todayKey
  };

  document.addEventListener('codesquared:auth', function (ev) {
    updateAuthUI(ev && ev.detail ? ev.detail.user : null);
  });

  /* Keyboard access for horizontally scrollable regions (tables, code previews). */
  function ensureScrollableFocus(root) {
    var nodes = (root || document).querySelectorAll('.table-wrap, .table-scroll, .preview-editor, pre.code');
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i].hasAttribute('tabindex')) nodes[i].setAttribute('tabindex', '0');
    }
  }
  document.addEventListener('DOMContentLoaded', function () {
    renderNav();
    ensureScrollableFocus();
    try {
      var mo = new MutationObserver(function () { ensureScrollableFocus(); });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
  });
})();

