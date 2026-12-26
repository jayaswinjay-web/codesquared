/* Application shell (LMS/ERP style) for product pages.
 * Replaces the top navigation with a sidebar on pages that include
 * <div id="site-nav"></div> and load this script. Guests can see the
 * shell, but lessons, practice and enterprise tools require sign-in.
 */
(function () {
  'use strict';

  var host = document.getElementById('site-nav');
  if (!host) return;

  var PG = 'https://playgroundofcodesquared.pages.dev/editor';
  var section = (document.documentElement.getAttribute('data-section') || '') || '';
  // Account-adjacent pages highlight the Account settings entry.
  if (section === 'student-verification') section = 'account';

  var session = null;
  try { session = window.CodeSquaredAuth && window.CodeSquaredAuth.me ? window.CodeSquaredAuth : null; } catch (_) { session = null; }

  function isTeacher(user) { return user && ['superadmin', 'org_admin', 'instructor'].indexOf(user.role) !== -1; }
  function isAdmin(user) { return user && (user.role === 'superadmin' || user.role === 'org_admin'); }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  var ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    learn: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/>',
    practice: '<path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="m13.5 5-3 14"/>',
    assessments: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m9 13 2 2 4-4"/>',
    interview: '<path d="M21 12a8 8 0 0 1-8 8H5l-2 2v-7a8 8 0 0 1 8-8h2a8 8 0 0 1 8 5z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>',
    compete: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3"/><path d="M17 6h3v1a3 3 0 0 1-3 3"/>',
    leaderboard: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    contests: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    challenges: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    games: '<path d="M6 8h12a4 4 0 0 1 4 4v1a3 3 0 0 1-3 3 3 3 0 0 1-2.4-1.2L15 13H9l-1.6 1.8A3 3 0 0 1 5 16a3 3 0 0 1-3-3v-1a4 4 0 0 1 4-4z"/><path d="M8 11v2M7 12h2"/><path d="M16.5 11.5h.01M15 13h.01"/>',
    community: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 5"/><path d="M18 20a5.5 5.5 0 0 0-3-4.9"/>',
    student: '<path d="m3 9 9-4 9 4-9 4z"/><path d="M7 11v5c1.5 1.2 3.2 1.8 5 1.8s3.5-.6 5-1.8v-5"/>',
    awards: '<circle cx="12" cy="9" r="5"/><path d="m8.5 13.5-1.5 7 5-3 5 3-1.5-7"/>',
    institution: '<path d="M4 21V8l8-4 8 4v13"/><path d="M9 21v-5h6v5"/><path d="M9 11h.01M15 11h.01"/>',
    batches: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    admin: '<path d="M12 3 5 6v6c0 4.2 2.7 7.3 7 9 4.3-1.7 7-4.8 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
    account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    subscription: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>',
    compiler: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m8 9 3 3-3 3"/><path d="M13 15h4"/>',
    certificate: '<path d="M6 3h9l4 4v9"/><path d="M6 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="M14 3v5h5"/><circle cx="17" cy="17" r="3"/><path d="m15.5 19.5-.5 2 2-1 2 1-.5-2"/>',
    home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'
  };

  function icon(name) {
    return '<span class="app-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">' +
      (ICONS[name] || '') + '</svg></span>';
  }

  function build(user) {
    var groups = [];
    // Students opening the institution page (their student panel) highlight My learning.
    var currentKey = (section === 'institution' && user && !isTeacher(user)) ? 'student' : section;
    function group(label, items) { if (items.length) groups.push({ label: label, items: items }); }
    function item(href, label, key, opts) {
      opts = opts || {};
      return { href: href, label: label, key: key, icon: opts.icon || key, external: !!opts.external };
    }

    group('Learn & practice', [
      item('/dashboard', 'Dashboard', 'dashboard'),
      item('/learn', 'Learn', 'learn'),
      item('/practice', 'Practice', 'practice'),
      item('/assessments', 'Assessments', 'assessments'),
      item('/interview', 'Interview prep', 'interview'),
      item('/compete', 'Compete', 'compete'),
      item('/leaderboard', 'Leaderboard', 'leaderboard')
    ]);
    group('Explore', [
      item('/contests', 'Contests', 'contests'),
      item('/challenges', 'Challenges', 'challenges'),
      item('/games', 'Games', 'games'),
      item('/community', 'Community', 'community')
    ]);
    if (user) {
      group('My progress', [
        item('/student', 'My learning', 'student'),
        item('/awards', 'Medals & awards', 'awards')
      ]);
    }
    if (isTeacher(user)) {
      var staff = [item('/institution', isAdmin(user) ? 'Institution console' : 'Teacher console', 'institution')];
      staff.push(item('/batches', 'Batches & enterprise', 'batches'));
      if (isAdmin(user)) staff.push(item('/admin', 'Admin console', 'admin'));
      group('Staff', staff);
    }
    if (user) {
      group('Account', [
        item('/account', 'Account settings', 'account'),
        item('/subscription', 'Plan & billing', 'subscription')
      ]);
    }
    group('Tools', [
      item(PG, 'Compiler', 'compiler', { external: true }),
      item('/certificate', 'Certificates', 'certificate'),
      item('/', 'Home', 'home')
    ]);

    var navHtml = '';
    groups.forEach(function (g) {
      navHtml += '<div class="app-nav-label">' + escapeHtml(g.label) + '</div>';
      g.items.forEach(function (it) {
        var active = it.key === currentKey && !it.external;
        var cls = active ? ' class="active" aria-current="page"' : '';
        var extAttrs = it.external ? ' target="_blank" rel="noopener"' : '';
        var ext = it.external
          ? ' <span class="app-ext" aria-hidden="true">↗</span><span class="app-sr"> (opens in a new tab)</span>'
          : '';
        navHtml += '<a href="' + escapeHtml(it.href) + '"' + cls + extAttrs + '>' + icon(it.icon) +
          '<span class="app-nav-text">' + escapeHtml(it.label) + '</span>' + ext + '</a>';
      });
    });

    var initial = '';
    var foot = '';
    if (user) {
      initial = String(user.displayName || user.username || '?').trim().charAt(0).toUpperCase() || '?';
      foot = '<div class="app-user"><span class="avatar" aria-hidden="true">' + escapeHtml(initial) + '</span>' +
        '<span class="app-user-meta"><span class="app-user-name">' + escapeHtml(user.displayName || user.username) + '</span>' +
        '<span class="app-user-role">' + escapeHtml(user.roleLabel || user.role || 'Learner') + '</span></span></div>' +
        '<button type="button" class="btn small ghost app-signout" id="appSignOut">Sign out</button>';
    } else {
      foot = '<a class="btn small primary app-auth-btn" href="/login">Sign in</a>' +
        '<a class="btn small ghost app-auth-btn" href="/register">Create account</a>' +
        '<span class="small muted app-foot-note">An account is needed for lessons, practice and progress.</span>';
    }

    var topRight = '';
    if (section === 'practice') {
      if (user) {
        topRight = '<a class="app-top-avatar" href="/account" aria-label="Account settings for ' +
          escapeHtml(user.displayName || user.username) + '">' + escapeHtml(initial) + '</a>';
      } else {
        topRight = '<a class="btn small primary app-top-cta" href="/login">Sign in</a>';
      }
    } else {
      topRight = '<a class="btn small primary app-top-cta" href="/practice">Practice</a>';
    }

    host.outerHTML =
      '<a class="app-skip" href="#main">Skip to main content</a>' +
      '<div class="app-shell" id="appShell">' +
      '  <aside class="app-side" id="appSide" aria-label="Product navigation">' +
      '    <a class="app-brand" href="/" aria-label="CODE SQUARED home">' +
      '      <img class="brand-mark" src="/favicon.svg" alt="" width="34" height="34" aria-hidden="true">' +
      '      <span class="brand-text"><span class="brand-line-1">CODE SQUARED</span></span>' +
      '    </a>' +
      '    <nav class="app-nav" aria-label="Sections">' + navHtml + '</nav>' +
      '    <div class="app-side-foot">' + foot + '</div>' +
      '  </aside>' +
      '  <div class="app-scrim" id="appScrim" aria-hidden="true"></div>' +
      '  <div class="app-main">' +
      '    <header class="app-topbar">' +
      '      <button type="button" class="app-menu-btn" id="appMenuBtn" aria-expanded="false" aria-controls="appSide" aria-label="Open navigation menu"><span class="app-menu-bars" aria-hidden="true"></span>Menu</button>' +
      '      <a class="app-brand app-topbar-brand" href="/" aria-label="CODE SQUARED home">' +
      '        <img class="brand-mark" src="/favicon.svg" alt="" width="26" height="26" aria-hidden="true">' +
      '        <span class="brand-text"><span class="brand-line-1">CODE SQUARED</span></span>' +
      '      </a>' +
      '      ' + topRight +
      '    </header>' +
      '    <div class="app-content" id="appContent"></div>' +
      '  </div>' +
      '</div>';

    // Page content goes inside the shell (no layout changes per page).
    var main = document.querySelector('main') || document.querySelector('.container, .ent-container');
    var content = document.getElementById('appContent');
    var skip = document.querySelector('.app-skip');
    if (main && content) {
      if (!main.id) main.id = 'main';
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      content.appendChild(main);
      if (main.classList.contains('container') || main.classList.contains('ent-container')) main.style.padding = '0';
      if (skip) skip.setAttribute('href', '#' + main.id);
    }

    var menuBtn = document.getElementById('appMenuBtn');
    var scrim = document.getElementById('appScrim');
    var side = document.getElementById('appSide');
    function setMenuState(open) {
      document.body.classList.toggle('app-nav-open', open);
      if (!menuBtn) return;
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }
    function closeNav(returnFocus) {
      if (!document.body.classList.contains('app-nav-open')) return;
      setMenuState(false);
      if (returnFocus && menuBtn) menuBtn.focus();
    }
    if (menuBtn) menuBtn.addEventListener('click', function () {
      var open = !document.body.classList.contains('app-nav-open');
      setMenuState(open);
      if (open && side) {
        var first = side.querySelector('.app-nav a');
        if (first) first.focus();
      }
    });
    if (scrim) scrim.addEventListener('click', function () { closeNav(false); });
    document.addEventListener('keydown', function (ev) {
      if ((ev.key === 'Escape' || ev.key === 'Esc') && document.body.classList.contains('app-nav-open')) closeNav(true);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) closeNav(false);
    });

    var signOut = document.getElementById('appSignOut');
    if (signOut) signOut.addEventListener('click', function () {
      signOut.disabled = true;
      var done = function () { location.href = '/'; };
      try { window.CodeSquaredAuth && window.CodeSquaredAuth.logout().then(done, done); } catch (_) { done(); }
    });
  }

  function boot() {
    document.body.classList.add('app-shell-body');
    if (!session) { build(null); return; }
    Promise.resolve(session.me()).then(function (res) { build(res && res.user ? res.user : null); })
      .catch(function () { build(null); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
