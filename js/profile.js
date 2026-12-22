/* Profile page: local progress, account sync, profile, security, invitations. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };
  var state = { user: null, profile: null, identities: [], sessions: [], submissions: [], problemTitles: null };
  var inviteParam = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function fmtDate(value) {
    if (!value) return '';
    var s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) s = s.replace(' ', 'T') + 'Z';
    var d = new Date(s);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }

  function showFlash(text, kind) {
    var el = $('flash');
    if (!text) { el.hidden = true; return; }
    el.hidden = false;
    el.className = 'alert ' + (kind === 'success' ? 'success' : kind === 'info' ? 'info' : kind === 'warn' ? 'warn' : 'error');
    el.textContent = text;
  }

  function setStatus(id, text, ok) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function statCard(label, value, dot, hint) {
    return '<div class="stat-card"><div class="stat-label"><span class="stat-dot ' + (dot || '') + '" aria-hidden="true"></span>' + esc(label) + '</div>' +
      '<div class="stat-value">' + esc(value) + '</div>' + (hint ? '<div class="stat-hint">' + esc(hint) + '</div>' : '') + '</div>';
  }

  function renderLocal() {
    var p = CodeSquared.getProgress();
    var solvedIds = Object.keys(p.solved || {});
    var stats = [
      { label: 'Solved', value: solvedIds.length, dot: 'green' },
      { label: 'XP', value: p.xp || 0, dot: 'purple' },
      { label: 'Streak', value: (p.streak || 0) + 'd', dot: 'amber' },
      { label: 'Lessons read', value: (window.CodeSquared && CodeSquared.getLessons ? CodeSquared.getLessons().length : 0), dot: 'green' },
      { label: 'Local submissions', value: (p.submissions || []).length, dot: '' }
    ];
    $('stats').innerHTML = stats.map(function (s) { return statCard(s.label, s.value, s.dot); }).join('');
    $('solvedList').innerHTML = solvedIds.length
      ? '<ul style="margin:0;padding-left:18px;line-height:1.95">' + solvedIds.map(function (id) {
          var it = p.solved[id] || {};
          return '<li><a class="link" href="/problem?id=' + encodeURIComponent(id) + '">' + esc(it.title || id) + '</a> ' +
            '<span class="muted">(' + esc(it.difficulty || 'Problem') + ')</span></li>';
        }).join('') + '</ul>'
      : 'No solved problems yet. <a class="link" href="/practice">Go to Practice</a>.';
    var acts = Object.keys(p.activity || {}).sort().reverse().slice(0, 14);
    $('activityList').innerHTML = acts.length
      ? '<ul style="margin:0;padding-left:18px;line-height:1.95">' + acts.map(function (d) {
          return '<li>' + esc(d) + ': ' + esc(String(p.activity[d])) + ' action(s)</li>';
        }).join('') + '</ul>'
      : 'No activity yet. Run or solve a problem to start a streak.';
    updateSyncCompare();
  }

  function updateSyncCompare() {
    var el = $('syncCompare');
    if (!el || !state.user) return;
    var local = CodeSquared.getProgress();
    var localSolved = Object.keys(local.solved || {}).length;
    var acct = state.accountProgress;
    if (!acct) { el.textContent = 'Local: ' + localSolved + ' solved.'; return; }
    var acctSolved = Object.keys(acct.solved || {}).length;
    el.textContent = 'Local browser: ' + localSolved + ' solved, ' + (local.xp || 0) + ' XP. Account: ' + acctSolved + ' solved, ' + (acct.xp || 0) + ' XP.';
  }

  function panelLink(user) {
    if (user.role === 'superadmin' || user.role === 'org_admin') return { href: '/admin', label: 'Open admin console' };
    return { href: '/institution', label: user.role === 'instructor' ? 'Open teacher panel' : 'Open student panel' };
  }

  function renderIdentity() {
    var user = state.user;
    if (!user) return;
    var con = panelLink(user);
    var inst = user.institution
      ? '<span class="badge info">' + esc(user.institution.name) + '</span><span class="badge">' + esc(user.institution.plan === 'enterprise' ? 'Enterprise' : 'Institution') + '</span>'
      : '';
    $('identityCard').innerHTML =
      '<div class="profile-identity">' +
        '<div class="avatar" aria-hidden="true">' + esc((user.displayName || user.username || '?').charAt(0).toUpperCase()) + '</div>' +
        '<div style="min-width:0">' +
          '<h2 style="margin:0;font-size:20px">' + esc(user.displayName || user.username) + '</h2>' +
          '<div class="small muted">@' + esc(user.username) + (user.email ? ' · ' + esc(user.email) : '') + '</div>' +
          '<div class="meta"><span class="badge admin">' + esc(user.roleLabel || user.role) + '</span>' +
            '<span class="badge ' + (user.status === 'active' ? 'success' : 'danger') + '">' + esc(user.status || 'active') + '</span>' + inst + '</div>' +
        '</div>' +
      '</div>' +
      (user.lastLoginAt ? '<p class="small muted" style="margin:0 0 10px">Last sign-in: ' + esc(fmtDate(user.lastLoginAt)) + '</p>' : '') +
      '<div class="quick-links">' +
        '<a class="btn primary small" href="' + con.href + '">' + esc(con.label) + '</a>' +
        '<a class="btn small" href="/practice">Practice problems</a>' +
        '<a class="btn small" href="/learn">Lessons</a>' +
        '<a class="btn small" href="/assessments">Assessments</a>' +
        '<button type="button" class="btn small ghost" id="profileSignoutBtn">Sign out</button>' +
      '</div>';
    var out = $('profileSignoutBtn');
    if (out) out.onclick = async function () {
      out.disabled = true;
      try { await auth.logout(); } catch (_) {}
      location.href = '/login';
    };
  }

  function renderInstitution() {
    var user = state.user;
    var info = $('institutionInfo'), form = $('inviteRedeemForm');
    if (!user) return;
    if (user.institution) {
      var inst = user.institution;
      info.innerHTML = '<dl class="kv">' +
        '<dt>Institution</dt><dd>' + esc(inst.name || '—') + '</dd>' +
        '<dt>Plan</dt><dd><span class="badge info">' + esc(inst.plan === 'enterprise' ? 'Enterprise' : 'Institution') + '</span></dd>' +
        '<dt>Status</dt><dd><span class="badge ' + (inst.status === 'active' ? 'success' : 'danger') + '">' + esc(inst.status || 'active') + '</span></dd>' +
        '<dt>Your role</dt><dd>' + esc(user.roleLabel || user.role) + '</dd>' +
        '</dl>' +
        '<div class="quick-links"><a class="btn small" href="/institution">' + (user.role === 'instructor' ? 'Teacher panel' : user.role === 'org_admin' ? 'Institution admin' : user.role === 'superadmin' ? 'Staff panel' : 'Student panel') + '</a>' +
        (user.role === 'org_admin' ? '<a class="btn small ghost" href="/admin">Admin console</a>' : '') + '</div>';
      form.hidden = true;
      return;
    }
    if (user.role === 'superadmin') {
      info.innerHTML = '<p class="small muted" style="margin:0">Super admin accounts are platform-wide and are not members of a single institution.</p>';
      form.hidden = true;
      return;
    }
    info.innerHTML = '<p class="small muted" style="margin:0">You are not part of an institution yet. If an administrator sent you an invitation link, sign in through that link or paste the code below.</p>';
    form.hidden = false;
  }

  function renderSessions() {
    var list = $('sessionList');
    var sessions = state.sessions || [];
    if (!sessions.length) {
      list.innerHTML = '<li>No active sessions were found.</li>';
      return;
    }
    list.innerHTML = sessions.map(function (s) {
      var ua = s.userAgent ? String(s.userAgent).slice(0, 110) : 'Unknown device';
      return '<li><strong>' + esc(ua) + '</strong>' + (s.current ? ' <span class="badge success">This session</span>' : '') +
        '<br>IP ' + esc(s.ip || 'unknown') + ' · Started ' + esc(fmtDate(s.createdAt)) + ' · Expires ' + esc(fmtDate(s.expiresAt)) + '</li>';
    }).join('');
    var btn = $('revokeOthersBtn');
    btn.disabled = !sessions.some(function (s) { return !s.current; });
  }

  function renderIdentities() {
    var el = $('identityList');
    var list = state.identities || [];
    if (!list.length) {
      el.textContent = 'No single sign-on identities are linked. Enterprise SSO links automatically when your provider returns the same email.';
      return;
    }
    el.innerHTML = '<ul class="session-list">' + list.map(function (i) {
      return '<li><strong>' + esc(i.provider === 'cloudflare_access' || i.provider === 'oidc' ? 'Enterprise SSO' : i.provider === 'google' ? 'Google' : i.provider) + '</strong>' +
        (i.email ? ' · ' + esc(i.email) : '') + '<br>Linked ' + esc(fmtDate(i.createdAt)) + (i.lastLoginAt ? ' · Last used ' + esc(fmtDate(i.lastLoginAt)) : '') + '</li>';
    }).join('') + '</ul>';
  }

  function submissionVerdictLabel(v) {
    return ({
      accepted: 'Accepted', wrong_answer: 'Wrong answer', compile_error: 'Compilation error',
      runtime_error: 'Runtime error', time_limit: 'Time limit exceeded', attempted: 'Attempted',
      failed: 'Failed', opened_in_compiler: 'Opened in compiler', lesson_read: 'Lesson read', error: 'Error'
    })[v] || (v ? String(v).replace(/_/g, ' ') : 'Submitted');
  }

  function renderSubmissions() {
    var el = $('submissionList');
    if (!el) return;
    var list = Array.isArray(state.submissions) ? state.submissions : [];
    if (!list.length) {
      el.innerHTML = '<p class="small muted" style="margin:0">No verified submissions yet. <a class="link" href="/practice">Open a problem</a> and submit a solution to see your verdict here.</p>';
      return;
    }
    function draw(titles) {
      var rows = list.slice(0, 25).map(function (s) {
        var raw = s.verdict || s.status || '';
        var ok = raw === 'accepted';
        var id = s.problem_id || '';
        var title = (titles && titles[id]) || id || 'Problem';
        var tests = (s.passed_tests != null && s.total_tests != null) ? (Number(s.passed_tests) + ' / ' + Number(s.total_tests)) : '—';
        var langLabel = ({ python: 'Python', javascript: 'Node.js', c: 'C', cpp: 'C++', java: 'Java', csharp: 'C#' })[s.lang] || s.lang || '—';
        return '<tr><td class="muted">' + esc(fmtDate(s.created_at)) + '</td>' +
          '<td><a class="link" href="/practice/' + encodeURIComponent(id) + '">' + esc(title) + '</a></td>' +
          '<td><span class="pill' + (ok ? ' easy' : '') + '">' + esc(submissionVerdictLabel(raw)) + '</span></td>' +
          '<td>' + esc(langLabel) + '</td><td>' + esc(tests) + '</td></tr>';
      }).join('');
      el.innerHTML = '<div class="table-wrap"><table><thead><tr><th>When</th><th>Problem</th><th>Verdict</th><th>Language</th><th>Tests passed</th></tr></thead><tbody>' +
        rows + '</tbody></table></div>' +
        (list.length > 25 ? '<p class="small muted" style="margin:8px 0 0">Showing the latest 25 of ' + list.length + ' submissions.</p>' : '');
    }
    if (state.problemTitles) { draw(state.problemTitles); return; }
    fetch('/api/preview/problems', { headers: { accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : []; }).then(function (problems) {
      var titles = {};
      (Array.isArray(problems) ? problems : []).forEach(function (p) { if (p && p.id) titles[p.id] = p.title; });
      state.problemTitles = titles;
      draw(titles);
    }).catch(function () { draw({}); });
  }

  function renderAccountStats() {
    var p = state.accountProgress || { solved: {}, xp: 0, streak: 0 };
    var solved = Object.keys(p.solved || {}).length;
    $('accountStats').innerHTML =
      statCard('Solved on account', solved, 'green') +
      statCard('Account XP', p.xp || 0, 'purple') +
      statCard('Streak', (p.streak || 0) + 'd', 'amber') +
      statCard('Submissions', state.submissionsCount || 0, '');
    updateSyncCompare();
  }

  async function loadSignedIn() {
    $('signedOutCard').hidden = true;
    $('signedInWrap').hidden = false;
    renderIdentity();
    renderInstitution();

    var results = await Promise.allSettled([
      auth.getProfile(), auth.loadProgress(), auth.submissions(), auth.sessions()
    ]);
    if (results[0].status === 'fulfilled') {
      var data = results[0].value;
      state.profile = data.profile || {};
      if (data.user) { state.user = data.user; state.identities = data.identities || []; }
      $('pfDisplayName').value = state.user.displayName || '';
      $('pfCountry').value = state.profile.country || '';
      $('pfGithub').value = state.profile.githubUrl || '';
      $('pfWebsite').value = state.profile.websiteUrl || '';
      $('pfBio').value = state.profile.bio || '';
      if ($('pfLeaderboardVisible')) $('pfLeaderboardVisible').checked = state.profile.leaderboardVisible !== false;
      if ($('pfIsMinor')) $('pfIsMinor').checked = !!state.profile.isMinor;
      renderIdentity();
      renderInstitution();
      renderIdentities();
    } else if (results[0].reason && results[0].reason.status === 401) {
      location.href = '/login?next=' + encodeURIComponent('/profile');
      return;
    }
    if (results[1].status === 'fulfilled') {
      state.accountProgress = results[1].value.progress || { solved: {}, xp: 0, streak: 0 };
      if (window.CodeSquared && state.accountProgress) {
        CodeSquared.mergeLessons(state.accountProgress.lessons || []);
        var lp = CodeSquared.getProgress();
        lp.notes = Object.assign({}, state.accountProgress.notes || {}, lp.notes || {});
        CodeSquared.saveProgress(lp);
      }
    }
    if (results[2].status === 'fulfilled') {
      state.submissions = results[2].value.submissions || [];
      state.submissionsCount = state.submissions.length;
    }
    if (results[3].status === 'fulfilled') {
      state.sessions = results[3].value.sessions || [];
      renderSessions();
    }
    renderAccountStats();
    renderSubmissions();
    renderLocal();
  }

  async function redeemInvite(code) {
    var btn = $('redeemBtn');
    btn.disabled = true;
    setStatus('redeemMsg', 'Joining institution...');
    try {
      var res = await auth.api('/api/institution/join', { method: 'POST', body: { inviteCode: code } });
      var u = res.user || {};
      var roleLabel = u.roleLabel || ({ org_admin: 'Organization admin', instructor: 'Teacher', student: 'Student' })[u.role] || u.role || 'member';
      try {
        sessionStorage.setItem('cs_flash', JSON.stringify({
          text: 'You joined ' + ((u.institution && u.institution.name) || 'the institution') + ' as ' + roleLabel + '.',
          kind: 'success'
        }));
      } catch (_) {}
      location.replace('/profile');
    } catch (err) {
      if (err && err.status === 401) { location.href = '/login?next=' + encodeURIComponent('/profile'); return; }
      setStatus('redeemMsg', err && err.message ? err.message : 'Could not join with that code.');
      if (inviteParam) showFlash(err && err.message ? err.message : 'Could not accept the invitation.', 'error');
      btn.disabled = false;
    }
  }

  function bindEvents() {
    $('syncBtn').addEventListener('click', async function () {
      var btn = $('syncBtn');
      btn.disabled = true;
      setStatus('syncMsg', 'Syncing...');
      try {
        var local = CodeSquared.getProgress();
        var lessons = (CodeSquared.getLessons ? CodeSquared.getLessons() : []);
        var payload = Object.assign({}, local, { lessons: lessons });
        var saved = await auth.saveProgress(payload);
        var serverProgress = (saved && saved.progress) || local;
        var merged = Object.assign({}, local, serverProgress);
        merged.submissions = local.submissions || [];
        CodeSquared.saveProgress(merged);
        CodeSquared.mergeLessons(serverProgress.lessons || lessons);
        state.accountProgress = serverProgress;
        renderLocal();
        renderAccountStats();
        setStatus('syncMsg', 'Progress synced and merged with your account.', true);
      } catch (err) {
        if (err && err.status === 401) { location.href = '/login?next=' + encodeURIComponent('/profile'); return; }
        setStatus('syncMsg', 'Sync failed: ' + (err && err.message ? err.message : 'unknown error') + ' (local progress is still saved)');
      }
      btn.disabled = false;
    });

    $('profileForm').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var btn = $('profileSaveBtn');
      btn.disabled = true;
      setStatus('profileMsg', 'Saving...');
      try {
        var payload = {
          displayName: $('pfDisplayName').value.trim(),
          bio: $('pfBio').value.trim(),
          country: $('pfCountry').value.trim(),
          githubUrl: $('pfGithub').value.trim(),
          websiteUrl: $('pfWebsite').value.trim(),
          leaderboardVisible: $('pfLeaderboardVisible') ? $('pfLeaderboardVisible').checked : true,
          isMinor: $('pfIsMinor') ? $('pfIsMinor').checked : false
        };
        var res = await auth.updateProfile(payload);
        state.profile = res.profile || payload;
        var refreshed = await auth.me(true);
        if (refreshed && refreshed.user) state.user = refreshed.user;
        if (res.user && res.user.displayName) $('pfDisplayName').value = res.user.displayName;
        renderIdentity();
        setStatus('profileMsg', 'Profile saved.', true);
      } catch (err) {
        if (err && err.status === 401) { location.href = '/login?next=' + encodeURIComponent('/profile'); return; }
        setStatus('profileMsg', err && err.message ? err.message : 'Could not save profile.');
      }
      btn.disabled = false;
    });

    $('passwordForm').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var cur = $('curPassword').value, next = $('newPassword').value, conf = $('confirmNewPassword').value;
      if (!cur || !next) { setStatus('passwordMsg', 'Enter your current and new password.'); return; }
      if (next !== conf) { setStatus('passwordMsg', 'New passwords do not match.'); return; }
      if (next.length < 10) { setStatus('passwordMsg', 'New password must be at least 10 characters and include a letter and a number.'); return; }
      var btn = $('passwordBtn');
      btn.disabled = true;
      setStatus('passwordMsg', 'Updating password...');
      try {
        await auth.changePassword(cur, next);
        $('curPassword').value = ''; $('newPassword').value = ''; $('confirmNewPassword').value = '';
        setStatus('passwordMsg', 'Password changed. Other sessions were signed out.', true);
        var s = await auth.sessions();
        state.sessions = s.sessions || [];
        renderSessions();
      } catch (err) {
        if (err && err.status === 401) { location.href = '/login?next=' + encodeURIComponent('/profile'); return; }
        setStatus('passwordMsg', err && err.message ? err.message : 'Could not change password.');
      }
      btn.disabled = false;
    });

    $('revokeOthersBtn').addEventListener('click', async function () {
      if (!window.confirm('Sign out all other sessions for your account?')) return;
      var btn = $('revokeOthersBtn');
      btn.disabled = true;
      setStatus('sessionsMsg', 'Signing out other sessions...');
      try {
        var res = await auth.revokeOtherSessions();
        setStatus('sessionsMsg', 'Signed out ' + (res.revoked || 0) + ' other session(s).', true);
        var s = await auth.sessions();
        state.sessions = s.sessions || [];
        renderSessions();
      } catch (err) {
        setStatus('sessionsMsg', err && err.message ? err.message : 'Could not revoke sessions.');
      }
      var hasOthers = (state.sessions || []).some(function (x) { return !x.current; });
      btn.disabled = !hasOthers;
    });

    $('inviteRedeemForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var code = $('redeemCode').value.trim();
      if (!code) { setStatus('redeemMsg', 'Paste the invitation code first.'); return; }
      redeemInvite(code);
    });
  }

  async function init() {
    bindEvents();
    renderLocal();

    try {
      var stored = sessionStorage.getItem('cs_flash');
      if (stored) {
        sessionStorage.removeItem('cs_flash');
        var f = JSON.parse(stored);
        showFlash(f.text, f.kind);
      }
    } catch (_) {}

    var params = new URLSearchParams(location.search);
    inviteParam = String(params.get('invite') || '').trim();

    var session = await auth.me().catch(function () { return { user: null }; });
    if (!session.user) {
      $('signedOutCard').hidden = false;
      if (inviteParam) {
        var note = $('guestInviteNote');
        note.hidden = false;
        note.innerHTML = 'You have an invitation code. <a class="link" href="/login?next=' +
          encodeURIComponent('/profile?invite=' + inviteParam) + '">Sign in or create an account</a> to accept it.';
      }
      return;
    }
    state.user = session.user;
    await loadSignedIn();
    if (inviteParam) {
      if (!state.user.institution && state.user.role !== 'superadmin') {
        $('redeemCode').value = inviteParam;
        redeemInvite(inviteParam);
      } else {
        showFlash('Your account already belongs to this or another institution, so the invitation was not applied.', 'info');
        if (window.history && history.replaceState) history.replaceState(null, '', '/profile');
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();

/* Privacy & data: export account/local data, import local progress, delete account. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  function msg(text, ok) {
    var el = $('privacyMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  function mergeProgress(local, incoming) {
    var out = local && typeof local === 'object' ? local : {};
    out.solved = Object.assign({}, out.solved || {});
    out.bookmarks = Object.assign({}, out.bookmarks || {});
    out.notes = Object.assign({}, out.notes || {});
    out.activity = Object.assign({}, out.activity || {});
    out.submissions = Array.isArray(out.submissions) ? out.submissions.slice() : [];
    out.xp = Number(out.xp || 0);
    out.streak = Number(out.streak || 0);
    if (!incoming || typeof incoming !== 'object') return out;
    if (incoming.solved && typeof incoming.solved === 'object') {
      Object.keys(incoming.solved).slice(0, 2000).forEach(function (k) {
        if (/^[a-zA-Z0-9_-]{1,40}$/.test(k) && !out.solved[k]) out.solved[k] = incoming.solved[k];
      });
    }
    if (incoming.bookmarks && typeof incoming.bookmarks === 'object') {
      Object.keys(incoming.bookmarks).slice(0, 1000).forEach(function (k) {
        if (/^[a-zA-Z0-9_-]{1,40}$/.test(k) && incoming.bookmarks[k]) out.bookmarks[k] = true;
      });
    }
    if (incoming.notes && typeof incoming.notes === 'object' && !Array.isArray(incoming.notes)) {
      Object.keys(incoming.notes).slice(0, 500).forEach(function (k) {
        if (!/^p\d{3,4}$/.test(k)) return;
        if (typeof incoming.notes[k] === 'string' && incoming.notes[k]) out.notes[k] = incoming.notes[k].slice(0, 4000);
      });
    }
    if (incoming.activity && typeof incoming.activity === 'object') {
      Object.keys(incoming.activity).slice(0, 2000).forEach(function (k) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
        out.activity[k] = Math.max(Number(out.activity[k] || 0), Number(incoming.activity[k]) || 0);
      });
    }
    out.xp = Math.max(out.xp, Number(incoming.xp) || 0);
    out.streak = Math.max(out.streak, Number(incoming.streak) || 0);
    if (Array.isArray(incoming.submissions)) {
      out.submissions = incoming.submissions.slice(0, 100).concat(out.submissions).slice(0, 100);
    }
    if (typeof incoming.lastActiveDay === 'string' && incoming.lastActiveDay > (out.lastActiveDay || '')) {
      out.lastActiveDay = incoming.lastActiveDay.slice(0, 10);
    }
    return out;
  }

  function initPrivacy() {
    var auth = window.CodeSquaredAuth;
    var exportAccount = $('exportAccountBtn');
    var exportLocal = $('exportLocalBtn');
    var importBtn = $('importLocalBtn');
    var importInput = $('importLocalInput');
    var deleteBtn = $('deleteAccountBtn');
    if (!exportAccount || !exportLocal || !importBtn || !deleteBtn) return;

    exportAccount.addEventListener('click', async function () {
      if (!auth) { msg('Account client unavailable.'); return; }
      exportAccount.disabled = true;
      msg('Preparing your export…');
      try {
        var session = await auth.me();
        if (!session.user) { msg('Sign in to export account data. On-device progress can be exported separately.'); exportAccount.disabled = false; return; }
        var data = await auth.api('/api/account/export');
        download('code-squared-account-export.json', JSON.stringify(data, null, 2));
        msg('Account export downloaded.', true);
      } catch (err) {
        msg((err && err.message) || 'Could not export your account data.');
      }
      exportAccount.disabled = false;
    });

    exportLocal.addEventListener('click', function () {
      if (!window.CodeSquared) { msg('Local progress is unavailable.'); return; }
      var payload = {
        format: 'code-squared-local-progress',
        version: 1,
        exportedAt: new Date().toISOString(),
        progress: CodeSquared.getProgress(),
        lessons: window.CodeSquared && CodeSquared.getLessons ? CodeSquared.getLessons() : []
      };
      download('code-squared-local-progress.json', JSON.stringify(payload, null, 2));
      msg('Local progress exported. Keep the file safe: clearing this browser deletes local progress.', true);
    });

    importBtn.addEventListener('click', function () { importInput.click(); });
    importInput.addEventListener('change', async function () {
      var file = importInput.files && importInput.files[0];
      importInput.value = '';
      if (!file) return;
      if (!window.CodeSquared) { msg('Local progress is unavailable.'); return; }
      try {
        var text = await file.text();
        var data = JSON.parse(text);
        var incoming = data && data.progress ? data.progress : data;
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
          msg('That file is not a CODE SQUARED progress export.');
          return;
        }
        var merged = mergeProgress(CodeSquared.getProgress(), incoming);
        CodeSquared.saveProgress(merged);
        if (Array.isArray(data.lessons) && CodeSquared.mergeLessons) CodeSquared.mergeLessons(data.lessons);
        msg('Progress imported and merged. Reloading…', true);
        setTimeout(function () { location.reload(); }, 700);
      } catch (err) {
        msg('Could not read that JSON file.');
      }
    });

    var deleteDialog = $('deleteDialog');
    var deleteSummary = $('deleteSummary');
    var deleteTransferWrap = $('deleteTransferWrap');
    var deleteTransfer = $('deleteTransfer');
    var deleteAckWrap = $('deleteAckWrap');
    var deleteAck = $('deleteAck');
    var deleteConfirmInput = $('deleteConfirmInput');
    var deleteConfirmBtn = $('deleteConfirmBtn');
    var deleteCancelBtn = $('deleteCancelBtn');
    var deleteMsgEl = $('deleteMsg');

    function setDeleteMsg(text, ok) {
      if (!deleteMsgEl) return;
      deleteMsgEl.textContent = text || '';
      deleteMsgEl.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
    }

    function escHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      });
    }

    function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

    function closeDeleteDialog() {
      if (deleteDialog) deleteDialog.hidden = true;
      deleteBtn.disabled = false;
    }

    if (deleteTransfer) {
      deleteTransfer.addEventListener('change', function () {
        if (!deleteAckWrap) return;
        var hasTransfer = !!deleteTransfer.value;
        deleteAckWrap.style.display = hasTransfer ? 'none' : 'flex';
        deleteAckWrap.hidden = hasTransfer;
        if (hasTransfer && deleteAck) deleteAck.checked = false;
      });
    }
    if (deleteCancelBtn) deleteCancelBtn.addEventListener('click', closeDeleteDialog);

    deleteBtn.addEventListener('click', async function () {
      if (!auth) { msg('Account client unavailable.'); return; }
      var session = await auth.me();
      if (!session.user) { msg('Sign in to delete an account. On-device progress can be cleared from your browser settings.'); return; }
      deleteBtn.disabled = true;
      msg('Checking what deleting your account affects…');
      try {
        var preview = await auth.api('/api/account/delete');
        var impact = (preview && preview.impact) || { taughtClasses: [], totalClasses: 0, totalStudents: 0, totalAssignments: 0, transferCandidates: [] };
        msg('');
        if (impact.totalClasses > 0) {
          var clsHtml = impact.taughtClasses.map(function (c) {
            return '<li><strong>' + escHtml(c.name) + '</strong> — ' + plural(c.studentCount, 'student') + ', ' + plural(c.assignmentCount, 'assignment') + '</li>';
          }).join('');
          deleteSummary.innerHTML = 'You teach ' + plural(impact.totalClasses, 'class') + ' with ' + plural(impact.totalStudents, 'student') +
            ' across ' + plural(impact.totalAssignments, 'assignment') + '. Choose a colleague to take them over, or confirm that deleting your account also deletes these classes and assignments:' +
            '<ul style="margin:8px 0 0;padding-left:18px">' + clsHtml + '</ul>';
          deleteTransferWrap.hidden = false;
          if (deleteTransfer) {
            deleteTransfer.innerHTML = '';
            var noneOpt = document.createElement('option');
            noneOpt.value = '';
            noneOpt.textContent = 'No transfer — delete my classes and assignments';
            deleteTransfer.appendChild(noneOpt);
            (impact.transferCandidates || []).forEach(function (c) {
              var opt = document.createElement('option');
              opt.value = c.id;
              opt.textContent = (c.displayName || c.username) + ' (@' + c.username + ') — ' + (c.roleLabel || c.role || 'Staff');
              deleteTransfer.appendChild(opt);
            });
            deleteTransfer.value = '';
          }
          if (deleteAckWrap) { deleteAckWrap.hidden = false; deleteAckWrap.style.display = 'flex'; }
          if (deleteAck) deleteAck.checked = false;
        } else {
          deleteSummary.textContent = 'Your account has no taught classes. Deleting your account removes your profile, progress, submissions, sessions and class memberships.';
          deleteTransferWrap.hidden = true;
          if (deleteAckWrap) { deleteAckWrap.hidden = true; deleteAckWrap.style.display = 'none'; }
        }
        if (deleteConfirmInput) deleteConfirmInput.value = '';
        setDeleteMsg('');
        deleteDialog.hidden = false;
        if (deleteConfirmInput) deleteConfirmInput.focus();
      } catch (err) {
        deleteBtn.disabled = false;
        msg((err && err.message) || 'Could not load the account deletion impact.');
      }
    });

    deleteConfirmBtn.addEventListener('click', async function () {
      if (!auth) { setDeleteMsg('Account client unavailable.'); return; }
      if (!deleteConfirmInput || deleteConfirmInput.value.trim() !== 'DELETE') {
        setDeleteMsg('Type DELETE exactly to confirm account deletion.');
        if (deleteConfirmInput) deleteConfirmInput.focus();
        return;
      }
      var payload = { confirm: 'DELETE' };
      if (deleteTransferWrap && !deleteTransferWrap.hidden) {
        if (deleteTransfer && deleteTransfer.value) {
          payload.transferTo = deleteTransfer.value;
        } else {
          if (!deleteAck || !deleteAck.checked) {
            setDeleteMsg('Choose a transfer recipient or check the box acknowledging that your classes and assignments will be deleted.');
            return;
          }
          payload.acknowledgeImpact = true;
        }
      }
      deleteConfirmBtn.disabled = true;
      setDeleteMsg('Deleting your account…');
      try {
        await auth.api('/api/account/delete', { method: 'POST', body: payload });
        try { await auth.logout(); } catch (_) {}
        location.href = '/';
      } catch (err) {
        setDeleteMsg((err && err.message) || 'Could not delete your account.');
        deleteConfirmBtn.disabled = false;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', initPrivacy);
})();

