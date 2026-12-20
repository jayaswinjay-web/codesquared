/* Sign-in / registration page logic. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var params = new URLSearchParams(location.search);
  var nextPath = '';
  var inviteFromUrl = String(params.get('invite') || '').trim();
  var pathMode = /\/register\/?$/.test(location.pathname) ? 'register' : '';
  var mode = params.get('mode') === 'register' || pathMode === 'register' ? 'register' : 'login';
  var config = { db: false, signupEnabled: true, signupRequireInvite: false, bootstrapSuperadmin: false, turnstileSiteKey: '', sso: [] };
  var turnstileToken = '';
  var turnstileWidget = null;
  var currentUser = null;

  var $ = function (id) { return document.getElementById(id); };
  var area = $('authArea'), notice = $('authNotice'), signedPanel = $('signedInPanel');
  var form = $('authForm'), msg = $('authMsg'), submitBtn = $('submitBtn');
  var tabLogin = $('tabLogin'), tabRegister = $('tabRegister');
  var usernameInput = $('username'), passwordInput = $('password'), confirmInput = $('confirmPassword');
  var emailInput = $('email'), displayNameInput = $('displayName'), inviteInput = $('inviteCode');
  var emailField = $('emailField'), displayNameField = $('displayNameField'), confirmField = $('confirmField');
  var inviteField = $('inviteField'), passwordHint = $('passwordHint');
  var bootstrapTokenField = $('bootstrapTokenField'), bootstrapTokenInput = $('bootstrapToken');
  var inviteBanner = $('inviteBanner'), authTitle = $('authTitle'), authSub = $('authSub');
  var usernameLabel = $('usernameLabel'), usernameHint = $('usernameHint');
  var turnstileSlot = $('turnstileSlot'), ssoList = $('ssoList');

  var SAFE_NEXT_EXACT = {
    '/': 1, '/profile': 1, '/account': 1, '/dashboard': 1, '/student': 1, '/subscription': 1,
    '/batches': 1, '/awards': 1, '/certificate': 1, '/admin': 1, '/institution': 1,
    '/leaderboard': 1, '/compete': 1, '/contests': 1, '/interview': 1, '/challenges': 1,
    '/games': 1, '/community': 1, '/pricing': 1, '/about': 1, '/privacy': 1, '/terms': 1, '/contact': 1
  };
  var SAFE_NEXT_BASES = ['/learn', '/practice', '/problem'];

  function isAllowedNextPath(pathname) {
    var p = String(pathname || '');
    if (!p || p.charAt(0) !== '/') return false;
    if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
    if (SAFE_NEXT_EXACT[p]) return true;
    for (var i = 0; i < SAFE_NEXT_BASES.length; i++) {
      var base = SAFE_NEXT_BASES[i];
      if (p === base) return true;
      if (p.indexOf(base + '/') !== 0) continue;
      var rest = p.slice(base.length + 1);
      if (!rest || rest.length > 120) continue;
      if (base === '/learn') {
        if (/^[a-z0-9-]+$/i.test(rest)) return true;
        if (/^[a-z0-9-]+\/lesson-\d{1,3}$/i.test(rest)) return true;
      } else if (/^[a-z0-9-]+$/i.test(rest)) {
        return true;
      }
    }
    return false;
  }

  function safeNext(v) {
    if (typeof v !== 'string') return '';
    v = v.trim();
    if (!v || v.length > 300) return '';
    if (v.charAt(0) !== '/' || v.charAt(1) === '/' || v.indexOf('\\') >= 0 || /[\u0000-\u001f\u007f]/.test(v)) return '';
    var u;
    try { u = new URL(v, location.origin); } catch (e) { return ''; }
    if (u.origin !== location.origin) return '';
    if (!isAllowedNextPath(u.pathname)) return '';
    var p = u.pathname;
    if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
    var out = p + u.search;
    return out.length > 300 ? '' : out;
  }

  nextPath = safeNext(params.get('next'));

  function showNotice(text, kind) {
    notice.hidden = !text;
    notice.className = 'alert ' + (kind === 'success' ? 'success' : kind === 'info' ? 'info' : 'error');
    notice.textContent = text || '';
  }

  function setMsg(text, ok) {
    msg.textContent = text || '';
    msg.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function defaultDestination(user, wasBootstrap) {
    if (nextPath) return nextPath;
    if (wasBootstrap) return '/admin';
    if (!user) return '/profile';
    if (user.role === 'superadmin' || user.role === 'org_admin') return '/admin';
    if (user.role === 'instructor') return '/institution';
    return '/profile';
  }

  function renderSso() {
    var providers = Array.isArray(config.sso) ? config.sso : [];
    var dest = nextPath || '/profile';
    ssoList.innerHTML = providers.map(function (p) {
      var label = escapeHtml(p.label || p.id || 'SSO');
      if (p.id === 'firebase') {
        // Firebase needs a client-side SDK call, not a plain link.
        if (p.configured) {
          return '<button type="button" class="sso-btn" id="firebaseGoogleBtn" data-firebase-google data-firebase-dest="' + escapeHtml(dest) + '">' +
            '<span>Google</span><span class="sso-meta">Continue &rarr;</span></button>';
        }
        return '<span class="sso-btn disabled" aria-disabled="true" title="' + escapeHtml(p.detail || 'Not enabled') + '">' +
          '<span>Google</span><span class="sso-meta">Not enabled</span></span>';
      }
      if (p.configured) {
        var href = (p.start || '/api/auth/sso/oidc/start') + '?return_to=' + encodeURIComponent(dest);
        return '<a class="sso-btn" href="' + href + '" rel="nofollow"><span>' + label + '</span><span class="sso-meta">Continue &rarr;</span></a>';
      }
      return '<span class="sso-btn disabled" aria-disabled="true" title="' + escapeHtml(p.detail || 'Not enabled') + '">' +
        '<span>' + label + '</span><span class="sso-meta">Not enabled</span></span>';
    }).join('');
    renderFirebaseEmailForm(providers);
  }

  /* Firebase email/password form, shown only when Firebase is configured.
   * Firebase itself owns email verification for these accounts. */
  function renderFirebaseEmailForm(providers) {
    var form = document.getElementById('firebaseEmailForm');
    if (!form) return;
    var fb = (providers || []).filter(function (p) { return p.id === 'firebase'; })[0];
    var configured = !!(fb && fb.configured);
    form.hidden = !configured;
    var heading = document.getElementById('firebaseEmailHeading');
    var button = document.getElementById('firebaseEmailBtn');
    if (!configured) return;
    if (heading) heading.textContent = mode === 'register' ? 'Create an account with email' : 'Sign in with email';
    if (button) button.textContent = mode === 'register' ? 'Create account' : 'Sign in';
    var note = document.getElementById('firebaseEmailNote');
    if (note) {
      note.textContent = mode === 'register'
        ? 'Your identity provider will send a verification email. Verify it, then sign in with the same address.'
        : 'Use your email and password. Your secure session is created after verification.';
    }
  }

  function bindFirebaseForm() {
    var form = document.getElementById('firebaseEmailForm');
    if (!form || form.dataset.bound === '1') return;
    form.dataset.bound = '1';
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var msg = document.getElementById('firebaseMsg');
      var emailEl = document.getElementById('firebaseEmail');
      var passEl = document.getElementById('firebasePassword');
      var btn = document.getElementById('firebaseEmailBtn');
      var address = (emailEl.value || '').trim();
      var pass = passEl.value || '';
      if (!address || !pass) { if (msg) { msg.textContent = 'Enter your email and password.'; msg.className = 'status err'; } return; }
      if (mode === 'register' && pass.length < 6) { if (msg) { msg.textContent = 'Use at least 6 characters.'; msg.className = 'status err'; } return; }
      if (!window.CodeSquaredFirebase) { if (msg) { msg.textContent = 'Email sign-in is not available on this deployment.'; msg.className = 'status err'; } return; }
      btn.disabled = true;
      if (msg) { msg.textContent = mode === 'register' ? 'Creating your account...' : 'Signing in...'; msg.className = 'status'; }
      try {
        await window.CodeSquaredFirebase.email(mode === 'register' ? 'register' : 'login', address, pass, nextPath || '/profile');
      } catch (err) {
        if (msg) { msg.textContent = (err && err.message) || 'Sign-in failed.'; msg.className = 'status err'; }
        btn.disabled = false;
      }
    });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function canRegister() {
    return !!config.bootstrapSuperadmin || !!inviteFromUrl || (config.signupEnabled !== false && !config.signupRequireInvite);
  }

  function updateInviteVisibility() {
    inviteField.hidden = mode !== 'register';
    bootstrapTokenField.hidden = mode !== 'register' || !config.bootstrapSuperadmin;
    inviteBanner.hidden = !inviteFromUrl;
    renderFirebaseEmailForm(Array.isArray(config.sso) ? config.sso : []);
    if (inviteFromUrl) {
      inviteBanner.innerHTML = '<strong>You have been invited.</strong> Create a new account with the invited email address, or sign in if you already have one. ' +
        (currentUser ? 'Use the button below to accept the invitation with your signed-in account.' : 'Your invitation code is filled in below.');
    }
  }

  function setMode(nextMode) {
    if (nextMode === 'register' && !canRegister()) {
      nextMode = 'login';
      showNotice(inviteFromUrl ? '' : 'Public sign-up is disabled on this deployment. Use an invitation link or sign in with SSO.', 'info');
    }
    mode = nextMode;
    var reg = mode === 'register';
    tabLogin.classList.toggle('active', !reg);
    tabRegister.classList.toggle('active', reg);
    tabLogin.setAttribute('aria-selected', String(!reg));
    tabRegister.setAttribute('aria-selected', String(reg));
    emailField.hidden = !reg;
    displayNameField.hidden = !reg;
    confirmField.hidden = !reg;
    passwordHint.hidden = !reg;
    usernameLabel.textContent = reg ? 'Username' : 'Username or email';
    usernameInput.setAttribute('autocomplete', reg ? 'username' : 'username');
    usernameInput.placeholder = reg ? 'e.g. ada_lovelace' : 'username or you@example.com';
    passwordInput.setAttribute('autocomplete', reg ? 'new-password' : 'current-password');
    passwordInput.placeholder = reg ? 'At least 10 characters' : 'Your password';
    confirmInput.required = reg;
    emailInput.required = reg;
    if (usernameHint) usernameHint.hidden = !reg;
    authTitle.textContent = reg ? 'Create your account' : 'Welcome back';
    authSub.textContent = reg
      ? 'One account works across the compiler, practice, lessons, and classroom panels.'
      : 'Sign in to sync progress, join a class, or manage your institution.';
    submitBtn.textContent = reg ? 'Create account' : 'Sign in';
    updateInviteVisibility();
    setMsg('');
  }

  function renderSignedIn(user) {
    currentUser = user;
    area.hidden = true;
    signedPanel.hidden = false;
    var role = escapeHtml(user.roleLabel || user.role);
    var inst = user.institution ? '<span class="badge info">' + escapeHtml(user.institution.name) + '</span>' : '';
    var links = [];
    if (user.role === 'superadmin' || user.role === 'org_admin') links.push('<a class="btn primary" href="/admin">Open admin console</a>');
    if (user.role === 'instructor' || user.role === 'student') links.push('<a class="btn primary" href="/institution">' + (user.role === 'instructor' ? 'Teacher panel' : 'Student panel') + '</a>');
    links.push('<a class="btn" href="/profile">Open profile</a>');

    var inviteBlock = '';
    if (inviteFromUrl) {
      if (user.institution) {
        inviteBlock = '<div class="alert info" style="margin-top:12px">You already belong to an institution, so this invitation cannot be applied to your account.</div>';
      } else if (user.role === 'superadmin') {
        inviteBlock = '<div class="alert info" style="margin-top:12px">Super admin accounts cannot join institutions through invitations.</div>';
      } else {
        inviteBlock = '<div class="alert info" style="margin-top:12px"><strong>Invitation pending.</strong> Accept it to join the institution with the role chosen by your administrator. ' +
          '<div class="form-actions"><button type="button" class="btn primary" id="acceptInviteBtn">Accept invitation</button><span id="acceptInviteMsg" class="status" role="status"></span></div></div>';
      }
    }
    signedPanel.innerHTML =
      '<div class="profile-identity">' +
        '<div class="avatar" aria-hidden="true">' + escapeHtml((user.displayName || user.username || '?').charAt(0).toUpperCase()) + '</div>' +
        '<div><h2 style="margin:0;font-size:20px">' + escapeHtml(user.displayName || user.username) + '</h2>' +
        '<div class="small muted">@' + escapeHtml(user.username) + (user.email ? ' · ' + escapeHtml(user.email) : '') + '</div>' +
        '<div class="meta"><span class="badge admin">' + role + '</span>' + inst + '</div></div>' +
      '</div>' +
      inviteBlock +
      '<div class="form-actions">' + links.join('') +
        '<button type="button" class="btn ghost" id="signoutBtn">Sign out</button></div>';

    var signoutBtn = $('signoutBtn');
    if (signoutBtn) signoutBtn.onclick = async function () {
      signoutBtn.disabled = true;
      try { await auth.logout(); } catch (_) {}
      location.href = '/login';
    };
    var acceptBtn = $('acceptInviteBtn');
    if (acceptBtn) acceptBtn.onclick = async function () {
      var m = $('acceptInviteMsg');
      acceptBtn.disabled = true;
      if (m) { m.textContent = 'Joining...'; m.className = 'status'; }
      try {
        var res = await auth.api('/api/institution/join', { method: 'POST', body: { inviteCode: inviteFromUrl } });
        await auth.me(true);
        location.href = defaultDestination(res.user || (await auth.me(true)).user, false);
      } catch (err) {
        if (m) { m.textContent = err.message || 'Could not accept invitation.'; m.className = 'status err'; }
        acceptBtn.disabled = false;
      }
    };
  }

  function renderTurnstile() {
    if (!config.turnstileSiteKey) return;
    turnstileSlot.hidden = false;
    if (!window.turnstile) return;
    if (turnstileWidget !== null) return;
    try {
      turnstileWidget = window.turnstile.render(turnstileSlot, {
        sitekey: config.turnstileSiteKey,
        callback: function (token) { turnstileToken = token || ''; },
        'expired-callback': function () { turnstileToken = ''; },
        'error-callback': function () { turnstileToken = ''; }
      });
    } catch (_) { /* widget will render on next attempt */ }
  }

  function loadTurnstile() {
    if (!config.turnstileSiteKey) { turnstileSlot.hidden = true; return; }
    if (window.turnstile) { renderTurnstile(); return; }
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.defer = true;
    s.onload = renderTurnstile;
    s.onerror = function () { /* server-side verification still applies */ };
    document.head.appendChild(s);
  }

  function resetTurnstile() {
    turnstileToken = '';
    if (turnstileWidget !== null && window.turnstile && window.turnstile.reset) {
      try { window.turnstile.reset(turnstileWidget); } catch (_) {}
    }
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    if (mode === 'register' && !canRegister()) return;
    setMsg('');
    var username = usernameInput.value.trim();
    var password = passwordInput.value;
    if (!username) { setMsg(mode === 'register' ? 'Choose a username.' : 'Enter your username or email.'); usernameInput.focus(); return; }
    if (!password) { setMsg('Enter your password.'); passwordInput.focus(); return; }
    if (mode === 'register') {
      var email = emailInput.value.trim();
      if (!email) { setMsg('Enter your email address.'); emailInput.focus(); return; }
      if (password !== confirmInput.value) { setMsg('Passwords do not match.'); confirmInput.focus(); return; }
      if (password.length < 10) { setMsg('Password must be at least 10 characters and include a letter and a number.'); passwordInput.focus(); return; }
      if (config.signupRequireInvite && !inviteInput.value.trim() && !inviteFromUrl) {
        setMsg('An invitation code is required on this deployment.'); inviteInput.focus(); return;
      }
      if (config.bootstrapSuperadmin && !bootstrapTokenInput.value) {
        setMsg('Enter the initial administrator setup token configured by the platform owner.');
        bootstrapTokenInput.focus(); return;
      }
    }
    if (config.turnstileSiteKey && !turnstileToken) {
      setMsg('Please complete the human verification check.'); return;
    }

    submitBtn.disabled = true;
    setMsg(mode === 'register' ? 'Creating your account...' : 'Signing in...');
    try {
      var user, bootstrap = false;
      if (mode === 'register') {
        var regPayload = {
          username: username, email: emailInput.value.trim(), displayName: displayNameInput.value.trim(),
          password: password, inviteCode: inviteInput.value.trim() || inviteFromUrl, turnstileToken: turnstileToken,
          bootstrapToken: config.bootstrapSuperadmin ? bootstrapTokenInput.value : ''
        };
        var regRes = await auth.register(regPayload);
        user = regRes.user; bootstrap = !!regRes.bootstrap;
      } else {
        var loginRes = await auth.login({ username: username, password: password, turnstileToken: turnstileToken });
        user = loginRes.user;
        if (inviteFromUrl && user && !user.institution && user.role !== 'superadmin') {
          try {
            var joined = await auth.api('/api/institution/join', { method: 'POST', body: { inviteCode: inviteFromUrl } });
            await auth.me(true);
            user = joined.user || user;
          } catch (joinErr) {
            location.href = '/profile?invite=' + encodeURIComponent(inviteFromUrl);
            return;
          }
        }
      }
      setMsg(mode === 'register' ? 'Account created. Redirecting...' : 'Signed in. Redirecting...', true);
      location.href = defaultDestination(user, bootstrap);
    } catch (err) {
      setMsg(err && err.message ? err.message : 'Something went wrong. Please try again.');
      resetTurnstile();
      submitBtn.disabled = false;
    }
  }

  async function init() {
    var ssoError = params.get('sso_error');
    if (ssoError) showNotice(ssoError, 'error');

    usernameHint = $('usernameHint');
    if (inviteFromUrl) inviteInput.value = inviteFromUrl;

    tabLogin.addEventListener('click', function () {
      if (location.pathname !== '/login') { location.href = '/login' + (location.search || ''); return; }
      setMode('login');
    });
    tabRegister.addEventListener('click', function () {
      if (location.pathname !== '/register') { location.href = '/register' + (location.search || ''); return; }
      setMode('register');
    });
    form.addEventListener('submit', onSubmit);
    inviteInput.addEventListener('input', updateInviteVisibility);

    var results = await Promise.all([auth.config(), auth.me()]);
    config = results[0] || config;
    var session = results[1] || {};

    if (config.db === false) {
      showNotice('Account services are not configured yet. Try again once the backend is enabled.', 'info');
    }
    if (config.signupRequireInvite && !inviteFromUrl && !config.bootstrapSuperadmin) {
      tabRegister.disabled = true;
      tabRegister.title = 'Sign-up requires an invitation code on this deployment';
    } else if (config.signupEnabled === false && !inviteFromUrl && !config.bootstrapSuperadmin) {
      tabRegister.disabled = true;
      tabRegister.title = 'Public sign-up is disabled; use an invitation link or SSO';
    }
    if (config.bootstrapSuperadmin && (config.signupEnabled !== false || inviteFromUrl)) {
      $('bootstrapCard').hidden = false;
    }

    renderSso();
    bindFirebaseForm();
    loadTurnstile();

    if (session.user) {
      renderSignedIn(session.user);
      return;
    }
    area.hidden = false;
    setMode(inviteFromUrl ? 'register' : mode);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
