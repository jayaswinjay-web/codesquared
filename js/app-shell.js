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

  var session = null;
  try { session = window.CodeSquaredAuth && window.CodeSquaredAuth.me ? window.CodeSquaredAuth : null; } catch (_) { session = null; }

  function isTeacher(user) { return user && ['superadmin', 'org_admin', 'instructor'].indexOf(user.role) !== -1; }
  function isAdmin(user) { return user && (user.role === 'superadmin' || user.role === 'org_admin'); }

  function build(user) {
    var items = [];
    var add = function (href, label, key, external) { items.push({ href: href, label: label, key: key, external: !!external }); };
    add('/dashboard', 'Dashboard', 'dashboard');
    add('/learn', 'Learn', 'learn');
    add('/practice', 'Practice', 'practice');
    add('/compete', 'Compete', 'compete');
    add('/leaderboard', 'Leaderboard', 'leaderboard');
    add('/practice?tab=interview', 'Interview prep', 'interview');
    if (user) add('/student', 'My learning', 'student');
    if (user) add('/awards', 'Medals & awards', 'awards');
    if (isTeacher(user)) add('/institution', isAdmin(user) ? 'Institution console' : 'Teacher console', 'institution');
    if (isTeacher(user)) add('/batches', 'Batches & enterprise', 'batches');
    if (isAdmin(user)) add('/admin', 'Admin console', 'admin');
    if (user) add('/account', 'Account settings', 'account');
    if (user) add('/subscription', 'Plan & billing', 'subscription');

    var mainItems = '';
    items.forEach(function (it) {
      mainItems += '<a href="' + it.href + '" class="' + (it.key === section ? 'active' : '') + '">' +
        '<span class="app-dot" aria-hidden="true"></span>' + it.label + '</a>';
    });

    var foot = '';
    if (user) {
      var initial = String(user.displayName || user.username || '?').charAt(0).toUpperCase();
      foot = '<div class="app-user"><span class="avatar" aria-hidden="true">' + initial + '</span>' +
        '<span class="app-user-meta"><span class="app-user-name">' + escapeText(user.displayName || user.username) + '</span><br>' +
        '<span class="app-user-role">' + escapeText(user.roleLabel || user.role) + '</span></span></div>' +
        '<button type="button" class="btn small ghost" id="appSignOut">Sign out</button>';
    } else {
      foot = '<a class="btn small primary" href="/login">Sign in</a>' +
        '<a class="btn small ghost" href="/register">Create account</a>' +
        '<span class="small muted">An account is needed for lessons and practice.</span>';
    }

    host.outerHTML =
      '<div class="app-shell" id="appShell">' +
      '  <aside class="app-side" id="appSide" aria-label="Product navigation">' +
      '    <a class="app-brand" href="/" aria-label="CODE SQUARED home">' +
      '      <img class="brand-mark" src="/favicon.svg" alt="" width="34" height="34" aria-hidden="true">' +
      '      <span class="brand-text"><span class="brand-line-1">CODE SQUARED</span></span>' +
      '    </a>' +
      '    <nav class="app-nav">' +
      '      <span class="app-nav-label">Learn & practice</span>' + mainItems +
      '      <span class="app-nav-label">Tools</span>' +
      '      <a href="' + PG + '" target="_blank" rel="noopener"><span class="app-dot" aria-hidden="true"></span>Compiler <span class="app-external">external</span></a>' +
      '      <a href="/certificate"><span class="app-dot" aria-hidden="true"></span>Certificates</a>' +
      '      <a href="/"><span class="app-dot" aria-hidden="true"></span>Marketing home</a>' +
      '    </nav>' +
      '    <div class="app-side-foot">' + foot + '</div>' +
      '  </aside>' +
      '  <div class="app-scrim" id="appScrim" aria-hidden="true"></div>' +
      '  <div class="app-main">' +
      '    <div class="app-topbar">' +
      '      <button type="button" class="app-menu-btn" id="appMenuBtn" aria-expanded="false">Menu</button>' +
      '      <a class="app-brand" href="/" style="border:0;padding:0" aria-label="CODE SQUARED home">' +
      '        <img class="brand-mark" src="/favicon.svg" alt="" width="26" height="26" aria-hidden="true">' +
      '        <span class="brand-text"><span class="brand-line-1">CODE SQUARED</span></span>' +
      '      </a>' +
      '      <a class="btn small primary" href="/practice" style="margin-left:auto">Practice</a>' +
      '    </div>' +
      '    <div class="app-content" id="appContent"></div>' +
      '  </div>' +
      '</div>';

    // Page content goes inside the shell (no layout changes per page).
    var main = document.querySelector('main, .container, .ent-container, main.container');
    var content = document.getElementById('appContent');
    if (main && content) {
      content.appendChild(main);
      if (main.classList.contains('container') || main.classList.contains('ent-container')) main.style.padding = '0';
    }

    var menuBtn = document.getElementById('appMenuBtn');
    var scrim = document.getElementById('appScrim');
    function close() { document.body.classList.remove('app-nav-open'); if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false'); }
    if (menuBtn) menuBtn.addEventListener('click', function () {
      var open = document.body.classList.toggle('app-nav-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    if (scrim) scrim.addEventListener('click', close);

    var signOut = document.getElementById('appSignOut');
    if (signOut) signOut.addEventListener('click', function () {
      signOut.disabled = true;
      var done = function () { location.href = '/'; };
      try { window.CodeSquaredAuth && window.CodeSquaredAuth.logout().then(done, done); } catch (_) { done(); }
    });
  }

  function escapeText(s) { return String(s == null ? '' : s).replace(/[<>"'&]/g, '').slice(0, 60); }

  function boot() {
    document.body.classList.add('app-shell-body');
    if (!session) { build(null); return; }
    Promise.resolve(session.me()).then(function (res) { build(res && res.user ? res.user : null); })
      .catch(function () { build(null); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();