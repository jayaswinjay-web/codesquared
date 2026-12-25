/* Admin console: super admin (platform scope) and organization admin (institution scope). */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };

  var ROLE_LABELS = { superadmin: 'Super admin', org_admin: 'Organization admin', instructor: 'Teacher', student: 'Student' };
  var PLAN_LABELS = {
    general: 'General question', single_user: 'Single User', student_india: 'Student (India)',
    institution: 'Institution', institution_100: 'Institution — 100 students', institution_300: 'Institution — 300 students', enterprise: 'Enterprise'
  };
  var CONTACT_ROLE_LABELS = { student: 'Student', instructor: 'Instructor / teacher', administrator: 'Institution administrator', other: 'Other' };

  var TAB_META = {
    overview: { title: 'Overview', sub: 'Platform usage, recent activity, and the providers active on this deployment.' },
    institutions: { title: 'Institutions', sub: 'Create and manage institutions, plans, seats, and email domains.' },
    users: { title: 'Users', sub: 'Search accounts, change roles, disable access, and unlock sign-in lockouts.' },
    invites: { title: 'Invitations', sub: 'Create single-use invitation links and revoke pending ones.' },
    'plan-requests': { title: 'Plan requests', sub: 'Requests submitted from the pricing page.' },
    messages: { title: 'Contact messages', sub: 'Messages submitted from the public contact form.' },
    reports: { title: 'Community reports', sub: 'Reports on problem discussions and shared solutions.' },
    'student-ids': { title: 'Student IDs', sub: 'One-time upload links and manual Student (India) verification reviews.' },
    audit: { title: 'Audit log', sub: 'Account, class, invitation, plan, and settings events in your scope.' },
    settings: { title: 'Settings', sub: 'Registration, leaderboard, and email-domain auto-join settings saved for the platform.' }
  };

  var ALL_TABS = ['overview', 'institutions', 'users', 'invites', 'plan-requests', 'messages', 'reports', 'student-ids', 'audit', 'settings'];

  var state = {
    user: null, isSuper: false, activeTab: 'overview',
    overview: null,
    institutions: [], institutionsLoaded: false, editingInstitutionId: null,
    instSearch: '',
    users: [], usersTotal: 0, usersOffset: 0, usersLimit: 100, editingUser: null,
    invites: [], planRequests: [], contactRequests: [], discussionReports: [], studentVerifications: [], canReview: false,
    auditLogs: [], auditTotal: 0, auditOffset: 0, auditLimit: 50,
    settings: null, deployment: null
  };

  var instSearchTimer = null, userSearchTimer = null, auditSearchTimer = null;

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function parseSqlDate(value) {
    if (!value) return null;
    var s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) s = s.replace(' ', 'T') + (s.length <= 19 ? 'Z' : '');
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(value) {
    if (!value) return '—';
    var d = parseSqlDate(value);
    return d ? d.toLocaleString() : String(value);
  }

  function shortDate(value) {
    if (!value) return '—';
    var d = parseSqlDate(value);
    return d ? d.toLocaleDateString() : String(value);
  }

  function roleLabel(role) { return ROLE_LABELS[role] || role || '—'; }
  function planLabel(plan) { return PLAN_LABELS[plan] || plan || '—'; }

  function roleBadge(role) {
    var cls = role === 'superadmin' ? 'admin' : role === 'org_admin' ? 'info' : role === 'instructor' ? 'warn' : '';
    return '<span class="badge ' + cls + '">' + esc(roleLabel(role)) + '</span>';
  }

  function planBadge(plan) {
    var cls = plan === 'enterprise' ? 'admin' : plan === 'institution' ? 'info' : '';
    return '<span class="badge ' + cls + '">' + esc(planLabel(plan)) + '</span>';
  }

  function statusBadge(status) {
    var s = String(status || 'active');
    var cls = s === 'active' || s === 'approved' ? 'success'
      : s === 'disabled' || s === 'rejected' ? 'danger'
      : s === 'suspended' || s === 'pending' || s === 'new' ? 'warn'
      : s === 'used' || s === 'read' ? 'info' : '';
    return '<span class="badge ' + cls + '">' + esc(s) + '</span>';
  }

  function statCard(label, value, dot, hint) {
    return '<div class="stat-card">' +
      '<div class="stat-label"><span class="stat-dot ' + (dot || '') + '" aria-hidden="true"></span>' + esc(label) + '</div>' +
      '<div class="stat-value">' + esc(value) + '</div>' +
      (hint ? '<div class="stat-hint">' + esc(hint) + '</div>' : '') +
      '</div>';
  }

  function showAlert(text, kind) {
    var el = $('globalAlert');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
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

  function goLogin() {
    location.href = '/login?next=' + encodeURIComponent('/admin');
  }

  async function api(path, opts) {
    try {
      return await auth.api(path, opts);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); throw err; }
      throw err;
    }
  }

  function handleError(err, fallback) {
    if (err && err.status === 401) { goLogin(); return; }
    showAlert((err && err.message) || fallback || 'Something went wrong.', 'error');
  }

  function tabFromHash() {
    var h = String(location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (ALL_TABS.indexOf(h) >= 0) {
      if (!state.isSuper && (h === 'institutions' || h === 'settings' || h === 'messages' || h === 'reports' || h === 'student-ids')) return 'overview';
      return h;
    }
    return 'overview';
  }

  /* ---------------- boot / shell ---------------- */

  function showDenied(text, linkLabel, href) {
    $('adminLoading').hidden = true;
    $('adminApp').hidden = true;
    $('adminDenied').hidden = false;
    $('deniedText').textContent = text;
    var links = $('deniedLinks');
    links.innerHTML = '';
    if (linkLabel && href) {
      var a = document.createElement('a');
      a.className = 'btn primary';
      a.href = href;
      a.textContent = linkLabel;
      links.appendChild(a);
    }
  }

  function configureRoleUI() {
    if (state.isSuper) return;
    $('tabBtnInstitutions').hidden = true;
    $('tabBtnSettings').hidden = true;
    $('tabBtnMessages').hidden = true;
    $('tabBtnReports').hidden = true;
    $('tabBtnStudentIds').hidden = true;
    var superOpt = $('userRoleFilter').querySelector('option[value="superadmin"]');
    if (superOpt) superOpt.remove();
    $('userInstFilter').hidden = true;
    $('invInstitutionField').hidden = true;
    var orgOpt = $('invOrgAdminOption');
    if (orgOpt) orgOpt.remove();
    $('prNote').textContent = 'Requests linked to your institution or account. A super admin reviews and approves them; nothing is charged automatically.';
  }

  function renderWho() {
    var u = state.user;
    var inst = u.institution && u.institution.name
      ? '<span class="badge info">' + esc(u.institution.name) + '</span>'
      : '';
    $('whoBox').innerHTML =
      '<strong>' + esc(u.displayName || u.username) + '</strong>' +
      '<span>@' + esc(u.username) + '</span>' +
      '<div class="meta" style="margin-top:6px">' + roleBadge(u.role) + inst + '</div>';
  }

  function updateCounts() {
    var stats = state.overview && state.overview.stats ? state.overview.stats : null;
    if (!stats) return;
    var inv = Number(stats.pendingInvites || 0);
    var pr = Number(stats.pendingPlanRequests || 0);
    var invEl = $('invCount'), prEl = $('prCount');
    if (invEl) { invEl.textContent = String(inv); invEl.hidden = inv === 0; }
    if (prEl) { prEl.textContent = String(pr); prEl.hidden = pr === 0; }
  }

  async function switchTab(tab, initial) {
    if (!state.isSuper && (tab === 'institutions' || tab === 'settings' || tab === 'messages' || tab === 'reports')) tab = 'overview';
    if (ALL_TABS.indexOf(tab) < 0) tab = 'overview';
    var changed = state.activeTab !== tab;
    state.activeTab = tab;

    var tabs = document.querySelectorAll('#consoleNav .console-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === tab;
      tabs[i].classList.toggle('active', on);
      if (on) tabs[i].setAttribute('aria-current', 'page'); else tabs[i].removeAttribute('aria-current');
    }
    var sections = document.querySelectorAll('.console-section');
    for (var j = 0; j < sections.length; j++) {
      sections[j].hidden = sections[j].getAttribute('data-tab') !== tab;
    }
    var meta = TAB_META[tab] || TAB_META.overview;
    $('tabTitle').textContent = meta.title;
    $('tabSub').textContent = tab === 'overview' && state.overview && state.overview.institution
      ? 'Institution overview for ' + state.overview.institution.name + '.'
      : meta.sub;
    $('tabActions').innerHTML = '<span class="badge info">' +
      (state.isSuper ? 'Platform scope' : 'Institution scope') + '</span>';

    if (!initial || location.hash !== '#' + tab) {
      try { history.replaceState(null, '', '#' + tab); } catch (_) { /* ignore */ }
    }
    if (changed || initial) showAlert('');

    if (tab === 'overview') await loadOverview();
    else if (tab === 'institutions') await loadInstitutions(state.instSearch);
    else if (tab === 'users') await loadUsers(false);
    else if (tab === 'invites') await loadInvites();
    else if (tab === 'plan-requests') await loadPlanRequests();
    else if (tab === 'messages') await loadContactRequests();
    else if (tab === 'reports') await loadDiscussionReports();
    else if (tab === 'student-ids') await loadStudentVerifications();
    else if (tab === 'audit') await loadAudit(false);
    else if (tab === 'settings') await loadSettings();
  }

  /* ---------------- overview ---------------- */

  async function loadOverview(silent) {
    try {
      var data = await api('/api/admin/overview');
      state.overview = data;
      renderOverview();
      updateCounts();
      if (state.activeTab === 'overview' && data.institution) {
        $('tabSub').textContent = 'Institution overview for ' + data.institution.name + '.';
      }
    } catch (err) {
      if (!silent) handleError(err, 'Could not load the overview.');
    }
  }

  function renderOverview() {
    var data = state.overview;
    if (!data) return;
    var s = data.stats || {};

    if (state.isSuper) {
      $('overviewStats').innerHTML =
        statCard('Accounts', s.users || 0, 'green', (s.activeUsers || 0) + ' active · ' + (s.disabledUsers || 0) + ' disabled') +
        statCard('Institutions', s.institutions || 0, 'purple', (s.activeInstitutions || 0) + ' active · ' + (s.suspendedInstitutions || 0) + ' suspended') +
        statCard('Classes', s.classes || 0, '', (s.students || 0) + ' students · ' + (s.instructors || 0) + ' teachers') +
        statCard('Assignments', s.assignments || 0, 'amber', (s.submissions || 0) + ' submissions recorded') +
        statCard('Pending reviews', s.pendingPlanRequests || 0, 'red', (s.pendingInvites || 0) + ' pending invitations');
    } else {
      $('overviewStats').innerHTML =
        statCard('Members', s.users || 0, 'green', (s.activeUsers || 0) + ' active · ' + (s.students || 0) + ' students · ' + (s.instructors || 0) + ' teachers') +
        statCard('Classes', s.classes || 0, '', 'Across the institution') +
        statCard('Assignments', s.assignments || 0, 'amber', (s.submissions || 0) + ' submissions recorded') +
        statCard('Pending invitations', s.pendingInvites || 0, 'purple', 'Single-use links not yet redeemed') +
        statCard('Plan requests', s.pendingPlanRequests || 0, 'red', 'Awaiting super admin review');
    }

    var instBox = $('overviewInstitution');
    if (data.institution) {
      var inst = data.institution;
      var seats = inst.seatLimit === null || inst.seatLimit === undefined
        ? (inst.seatsUsed || 0) + ' used · unlimited'
        : (inst.seatsUsed || 0) + ' used of ' + inst.seatLimit + ' seats';
      var domains = (inst.domains || []).length
        ? (inst.domains || []).map(function (d) { return '<span class="badge mono">' + esc(d) + '</span>'; }).join(' ')
        : '<span class="muted">No email domains configured</span>';
      instBox.hidden = false;
      instBox.innerHTML =
        '<div class="console-card-head"><div><h2>' + esc(inst.name) + '</h2>' +
        '<p>Slug: <span class="mono">' + esc(inst.slug) + '</span> · Created ' + esc(shortDate(inst.createdAt)) + '</p></div>' +
        '<div>' + planBadge(inst.plan) + ' ' + statusBadge(inst.status) + '</div></div>' +
        '<dl class="kv">' +
          '<dt>Seats</dt><dd>' + esc(seats) + '</dd>' +
          '<dt>Email domains</dt><dd>' + domains + '</dd>' +
          '<dt>SSO-only sign-in</dt><dd>' + (inst.ssoRequired ? '<span class="badge success">Required</span>' : 'Optional') + '</dd>' +
          '<dt>Domain auto-join</dt><dd>' + (inst.allowDomainJoin ? '<span class="badge success">Enabled</span>' : 'Disabled') + '</dd>' +
          '<dt>Limits</dt><dd>' + esc(inst.limits && inst.limits.maxClassesPerTeacher === null ? 'Unlimited classes and students (Enterprise)' : (inst.limits ? inst.limits.maxClassesPerTeacher + ' active classes per teacher · ' + inst.limits.maxStudentsPerClass + ' students per class' : '—')) + '</dd>' +
        '</dl>' +
        '<div class="quick-links">' +
          '<a class="btn small" href="/institution?institutionId=' + encodeURIComponent(inst.id) + '">Open teacher / staff panel</a>' +
          (state.isSuper ? '<a class="btn small ghost" href="/institution">All institutions panel</a>' : '') +
        '</div>';
    } else {
      instBox.hidden = true;
      instBox.innerHTML = '';
    }

    var providers = Array.isArray(data.sso) ? data.sso : [];
    $('overviewSso').innerHTML = providers.map(function (p) {
      return '<div class="sso-btn' + (p.configured ? '' : ' disabled') + '" title="' + esc(p.detail || '') + '">' +
        '<span>' + esc(p.label || p.id) + '</span>' +
        '<span class="sso-meta">' + (p.configured ? 'Configured' : 'Not configured') + '</span></div>';
    }).join('') || '<p class="small muted" style="margin:0">No SSO providers are available on this deployment.</p>';

    var audits = Array.isArray(data.recentAudit) ? data.recentAudit : [];
    $('overviewAuditBody').innerHTML = audits.map(auditRow).join('');
    $('overviewAuditEmpty').hidden = audits.length > 0;
  }

  function auditRow(a) {
    var details = a.details && Object.keys(a.details).length ? JSON.stringify(a.details) : '';
    return '<tr>' +
      '<td>' + esc(fmtDate(a.createdAt)) + '</td>' +
      '<td><span class="cell-main">@' + esc(a.actorUsername || 'system') + '</span>' +
        (a.actorRole ? '<div class="cell-sub">' + esc(roleLabel(a.actorRole)) + '</div>' : '') + '</td>' +
      '<td><span class="badge mono">' + esc(a.action || '') + '</span></td>' +
      '<td>' + (a.targetType || a.targetId
        ? '<span class="cell-main">' + esc(a.targetType || 'target') + '</span><div class="cell-sub mono">' + esc(a.targetId || '') + '</div>'
        : '<span class="muted">—</span>') + '</td>' +
      '<td>' + (details ? '<div class="audit-details">' + esc(details) + '</div>' : '<span class="muted">—</span>') + '</td>' +
      '</tr>';
  }

  function auditRowFull(a) {
    var details = a.details && Object.keys(a.details).length ? JSON.stringify(a.details) : '';
    return '<tr>' +
      '<td>' + esc(fmtDate(a.createdAt)) + '</td>' +
      '<td><span class="cell-main">@' + esc(a.actorUsername || 'system') + '</span>' +
        (a.actorRole ? '<div class="cell-sub">' + esc(roleLabel(a.actorRole)) + '</div>' : '') + '</td>' +
      '<td><span class="badge mono">' + esc(a.action || '') + '</span></td>' +
      '<td>' + (a.targetType || a.targetId
        ? '<span class="cell-main">' + esc(a.targetType || 'target') + '</span><div class="cell-sub mono">' + esc(a.targetId || '') + '</div>'
        : '<span class="muted">—</span>') + '</td>' +
      '<td>' + (details ? '<div class="audit-details">' + esc(details) + '</div>' : '<span class="muted">—</span>') + '</td>' +
      '<td class="mono">' + esc(a.ip || '—') + '</td>' +
      '</tr>';
  }

  /* ---------------- institutions ---------------- */

  async function loadInstitutions(q) {
    try {
      var path = '/api/admin/institutions' + (q ? '?q=' + encodeURIComponent(q) : '');
      var data = await api(path);
      state.institutions = data.institutions || [];
      state.institutionsLoaded = true;
      renderInstitutions();
      populateInstitutionSelects();
    } catch (err) {
      handleError(err, 'Could not load institutions.');
    }
  }

  function renderInstitutions() {
    if (!state.isSuper) return;
    var list = state.institutions || [];
    $('instBody').innerHTML = list.map(function (i) {
      var seats = i.seatLimit === null || i.seatLimit === undefined
        ? (i.seatsUsed || 0) + ' / unlimited'
        : (i.seatsUsed || 0) + ' / ' + i.seatLimit;
      var domains = (i.domains || []).length
        ? (i.domains || []).map(function (d) { return '<span class="badge mono">' + esc(d) + '</span>'; }).join(' ')
        : '<span class="muted">—</span>';
      return '<tr>' +
        '<td><span class="cell-main">' + esc(i.name) + '</span><div class="cell-sub mono">' + esc(i.slug) + '</div></td>' +
        '<td>' + planBadge(i.plan) + '</td>' +
        '<td>' + statusBadge(i.status) + '</td>' +
        '<td>' + esc(seats) + '</td>' +
        '<td>' + domains + '</td>' +
        '<td>' + esc(i.classCount || 0) + ' class(es)<div class="cell-sub">' + esc(i.assignmentCount || 0) + ' assignment(s) · ' + esc(i.pendingInvites || 0) + ' pending invite(s)</div></td>' +
        '<td class="actions">' +
          '<button type="button" class="btn tiny" data-inst-action="edit" data-id="' + esc(i.id) + '">Edit</button>' +
          '<a class="btn tiny ghost" href="/institution?institutionId=' + encodeURIComponent(i.id) + '">Staff panel</a>' +
          '<button type="button" class="btn tiny danger" data-inst-action="delete" data-id="' + esc(i.id) + '">Delete</button>' +
        '</td>' +
        '</tr>';
    }).join('');
    $('instEmpty').hidden = list.length > 0;
    $('instEmpty').textContent = state.instSearch
      ? 'No institutions match "' + state.instSearch + '".'
      : 'No institutions yet. Create one for a classroom or organization.';
  }

  function populateInstitutionSelects() {
    var list = state.institutions || [];

    // Invitation institution select
    var invSel = $('invInstitution');
    if (invSel) {
      var prev = invSel.value;
      if (state.isSuper) {
        invSel.innerHTML = list.length
          ? list.map(function (i) {
              return '<option value="' + esc(i.id) + '">' + esc(i.name) + (i.status !== 'active' ? ' (suspended)' : '') + '</option>';
            }).join('')
          : '<option value="">No institutions yet</option>';
      } else {
        var own = state.user && state.user.institution ? state.user.institution : null;
        invSel.innerHTML = own ? '<option value="' + esc(own.id) + '">' + esc(own.name) + '</option>' : '<option value="">No institution</option>';
      }
      if (prev && invSel.querySelector('option[value="' + String(prev).replace(/"/g, '\\"') + '"]')) invSel.value = prev;
    }

    // User institution filter (super admin only)
    var filterSel = $('userInstFilter');
    if (filterSel && state.isSuper) {
      var prevFilter = filterSel.value;
      filterSel.innerHTML = '<option value="">All institutions</option>' +
        '<option value="none">Platform only (no institution)</option>' +
        list.map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.name) + '</option>'; }).join('');
      if (prevFilter && (prevFilter === 'none' || filterSel.querySelector('option[value="' + String(prevFilter).replace(/"/g, '\\"') + '"]'))) {
        filterSel.value = prevFilter;
      }
    }
  }

  function syncInstPlanUI() {
    var plan = $('instPlan').value;
    if (plan === 'enterprise') {
      $('instSsoRequired').disabled = false;
      $('instSeatLimit').placeholder = 'Leave blank for unlimited';
      $('instSeatHint').textContent = 'Enterprise: leave blank for unlimited seats, or set any seat limit. Classes and students per class are unlimited.';
    } else {
      $('instSsoRequired').checked = false;
      $('instSsoRequired').disabled = true;
      $('instSeatLimit').placeholder = '100';
      $('instSeatHint').textContent = 'Institution defaults to 100 seats and allows 10 active classes per teacher, 150 students per class.';
    }
  }

  function openInstitutionForm(inst) {
    var form = $('instForm');
    form.reset();
    $('instAllowDomainJoin').checked = true;
    $('instSsoRequired').checked = false;
    setStatus('instFormMsg', '');
    if (inst) {
      state.editingInstitutionId = inst.id;
      $('instFormTitle').textContent = 'Edit institution';
      $('instSubmitBtn').textContent = 'Save changes';
      $('instName').value = inst.name || '';
      $('instSlug').value = inst.slug || '';
      $('instPlan').value = inst.plan || 'institution';
      $('instSeatLimit').value = inst.seatLimit === null || inst.seatLimit === undefined ? '' : String(inst.seatLimit);
      $('instDomains').value = (inst.domains || []).join(', ');
      $('instSsoRequired').checked = !!inst.ssoRequired;
      $('instAllowDomainJoin').checked = !!inst.allowDomainJoin;
      $('instAdminField').hidden = true;
      $('instSlug').placeholder = 'Leave blank to keep the current slug';
    } else {
      state.editingInstitutionId = null;
      $('instFormTitle').textContent = 'Create institution';
      $('instSubmitBtn').textContent = 'Create institution';
      $('instPlan').value = 'institution';
      $('instSlug').placeholder = 'auto-generated from name';
      $('instAdminField').hidden = false;
      $('instAdmin').value = '';
    }
    syncInstPlanUI();
    $('instFormCard').hidden = false;
    if ($('instFormCard').scrollIntoView) $('instFormCard').scrollIntoView({ block: 'nearest' });
  }

  function closeInstitutionForm() {
    state.editingInstitutionId = null;
    $('instFormCard').hidden = true;
    $('instForm').reset();
    setStatus('instFormMsg', '');
  }

  async function submitInstitution(ev) {
    ev.preventDefault();
    var name = $('instName').value.replace(/\s+/g, ' ').trim();
    if (name.length < 2) { setStatus('instFormMsg', 'Institution name must be at least 2 characters.'); $('instName').focus(); return; }
    var editingId = state.editingInstitutionId;
    var payload = {
      name: name,
      slug: $('instSlug').value.trim(),
      plan: $('instPlan').value,
      seatLimit: $('instSeatLimit').value.trim() === '' ? '' : $('instSeatLimit').value.trim(),
      domains: $('instDomains').value,
      ssoRequired: $('instSsoRequired').checked,
      allowDomainJoin: $('instAllowDomainJoin').checked
    };
    if (!editingId) payload.adminUsername = $('instAdmin').value.trim();

    var btn = $('instSubmitBtn');
    btn.disabled = true;
    setStatus('instFormMsg', editingId ? 'Saving...' : 'Creating...');
    try {
      if (editingId) {
        await api('/api/admin/institutions/' + encodeURIComponent(editingId), { method: 'PATCH', body: payload });
        showAlert('Institution updated.', 'success');
      } else {
        await api('/api/admin/institutions', { method: 'POST', body: payload });
        showAlert('Institution created.', 'success');
      }
      closeInstitutionForm();
      await loadInstitutions(state.instSearch);
      await loadOverview(true);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('instFormMsg', (err && err.message) || 'Could not save the institution.');
    }
    btn.disabled = false;
  }

  async function onInstitutionAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-inst-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-inst-action');
    var id = btn.getAttribute('data-id');
    var inst = (state.institutions || []).filter(function (i) { return i.id === id; })[0];
    if (!inst) return;
    if (action === 'edit') { openInstitutionForm(inst); return; }
    if (action === 'delete') {
      if (!window.confirm('Delete "' + inst.name + '"? This only works when the institution has no members, classes, or assignments.')) return;
      btn.disabled = true;
      try {
        await api('/api/admin/institutions/' + encodeURIComponent(id), { method: 'DELETE' });
        showAlert('Institution "' + inst.name + '" deleted.', 'success');
        if (state.editingInstitutionId === id) closeInstitutionForm();
        await loadInstitutions(state.instSearch);
        await loadOverview(true);
      } catch (err) {
        handleError(err, 'Could not delete the institution.');
        btn.disabled = false;
      }
    }
  }

  /* ---------------- users ---------------- */

  async function loadUsers(resetOffset) {
    if (resetOffset) state.usersOffset = 0;
    var params = new URLSearchParams();
    var q = $('userSearch').value.trim();
    var role = $('userRoleFilter').value;
    var status = $('userStatusFilter').value;
    var inst = state.isSuper ? $('userInstFilter').value : '';
    if (q) params.set('q', q);
    if (role) params.set('role', role);
    if (status) params.set('status', status);
    if (inst) params.set('institutionId', inst);
    params.set('limit', String(state.usersLimit));
    params.set('offset', String(state.usersOffset));
    try {
      var data = await api('/api/admin/users?' + params.toString());
      state.users = data.users || [];
      state.usersTotal = Number(data.total || 0);
      renderUsers();
    } catch (err) {
      handleError(err, 'Could not load users.');
    }
  }

  function renderUsers() {
    var list = state.users || [];
    $('usersBody').innerHTML = list.map(function (u) {
      var instCell = u.institutionName
        ? '<span class="cell-main">' + esc(u.institutionName) + '</span><div class="cell-sub">' + esc(planLabel(u.institutionPlan)) + (u.institutionStatus === 'suspended' ? ' · suspended' : '') + '</div>'
        : '<span class="muted">Platform only</span>';
      var lockBadge = u.locked
        ? ' <span class="badge danger">Locked</span>'
        : (u.failedLoginCount > 0 ? ' <span class="badge warn">' + esc(u.failedLoginCount) + ' failed</span>' : '');
      var activity = esc(u.solvedCount || 0) + ' solved · ' + esc(u.xp || 0) + ' XP<div class="cell-sub">' +
        esc(u.submissionCount || 0) + ' submission(s)' + (u.classCount ? ' · ' + esc(u.classCount) + ' class(es)' : '') + '</div>';
      return '<tr>' +
        '<td><span class="cell-main">' + esc(u.displayName || u.username) + '</span><div class="cell-sub">@' + esc(u.username) + (u.email ? ' · ' + esc(u.email) : '') + '</div></td>' +
        '<td>' + roleBadge(u.role) + '</td>' +
        '<td>' + instCell + '</td>' +
        '<td>' + statusBadge(u.status) + lockBadge + '</td>' +
        '<td>' + esc(fmtDate(u.lastLoginAt)) + '<div class="cell-sub">Joined ' + esc(shortDate(u.createdAt)) + '</div></td>' +
        '<td>' + activity + '</td>' +
        '<td class="actions">' +
          '<button type="button" class="btn tiny" data-user-action="edit" data-id="' + esc(u.id) + '">Edit</button>' +
          (u.locked ? ' <button type="button" class="btn tiny ghost" data-user-action="unlock" data-id="' + esc(u.id) + '">Unlock</button>' : '') +
        '</td>' +
        '</tr>';
    }).join('');
    $('usersEmpty').hidden = list.length > 0;

    var start = state.usersTotal === 0 ? 0 : state.usersOffset + 1;
    var end = Math.min(state.usersOffset + state.usersLimit, state.usersTotal);
    $('usersPagerInfo').textContent = 'Showing ' + start + '–' + end + ' of ' + state.usersTotal + ' account(s)';
    $('usersPrev').disabled = state.usersOffset <= 0;
    $('usersNext').disabled = state.usersOffset + state.usersLimit >= state.usersTotal;
  }

  function updateEditUserHints() {
    var u = state.editingUser;
    if (!u) return;
    var role = $('editUserRole').value;
    var hint = $('editUserHint');
    var instSel = $('editUserInstitution');
    if (role === 'superadmin') {
      instSel.value = '';
      instSel.disabled = true;
      hint.hidden = false;
      hint.textContent = 'Super admin accounts are platform-wide and are not members of a single institution.';
    } else {
      if (state.isSuper) instSel.disabled = false;
      if (role === 'org_admin' || role === 'instructor') {
        if (state.isSuper && !instSel.value) {
          hint.hidden = false;
          hint.className = 'alert warn';
          hint.textContent = 'Organization admins and teachers must belong to an institution. Select one above.';
        } else if (state.isSuper) {
          hint.hidden = true;
        }
      } else if (state.isSuper) {
        hint.hidden = true;
      }
    }
    if (hint.className.indexOf('warn') >= 0 && hint.textContent.indexOf('must belong') < 0) hint.className = 'alert info';
    if (u.id === state.user.id) {
      hint.hidden = false;
      hint.className = 'alert info';
      hint.textContent = 'This is your own account. You cannot demote or disable yourself.';
    }
  }

  function openUserDialog(u) {
    state.editingUser = u;
    var roleSel = $('editUserRole');
    var roles;
    if (state.isSuper) roles = ['student', 'instructor', 'org_admin', 'superadmin'];
    else roles = ['student', 'instructor'];
    if (roles.indexOf(u.role) < 0) roles.push(u.role);
    roleSel.innerHTML = roles.map(function (r) {
      return '<option value="' + esc(r) + '">' + esc(roleLabel(r)) + '</option>';
    }).join('');
    roleSel.value = u.role;
    // Prevent a non-super admin from targeting a role their server scope rejects.
    if (!state.isSuper) roleSel.disabled = ['student', 'instructor'].indexOf(u.role) < 0;
    else roleSel.disabled = false;

    $('editUserStatus').value = u.status === 'disabled' ? 'disabled' : 'active';

    var instSel = $('editUserInstitution');
    if (state.isSuper) {
      var opts = ['<option value="">Platform only (no institution)</option>'];
      (state.institutions || []).forEach(function (i) {
        opts.push('<option value="' + esc(i.id) + '">' + esc(i.name) + (i.status !== 'active' ? ' (suspended)' : '') + '</option>');
      });
      instSel.innerHTML = opts.join('');
      instSel.value = u.institutionId || '';
      instSel.disabled = false;
    } else {
      var own = state.user.institution || { id: u.institutionId, name: u.institutionName || 'Your institution' };
      instSel.innerHTML = '<option value="' + esc(own.id || '') + '">' + esc(own.name || own.id || 'Your institution') + '</option>';
      instSel.value = own.id || u.institutionId || '';
      instSel.disabled = true;
    }

    $('editUserUnlock').checked = !!u.locked;
    $('editUserUnlockRow').hidden = !(u.locked || u.failedLoginCount > 0);

    $('userDialogTitle').textContent = 'Edit ' + (u.displayName || u.username);
    $('userDialogSub').textContent = '@' + u.username + (u.email ? ' · ' + u.email : '') + ' · joined ' + shortDate(u.createdAt);
    $('editUserHint').hidden = true;
    $('editUserHint').className = 'alert info';
    setStatus('editUserMsg', '');

    updateEditUserHints();

    var dialog = $('userDialog');
    if (dialog && typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else if (dialog) {
      dialog.setAttribute('open', '');
    }
  }

  function closeUserDialog() {
    var dialog = $('userDialog');
    if (dialog && typeof dialog.close === 'function' && dialog.open) dialog.close();
    else if (dialog) dialog.removeAttribute('open');
    state.editingUser = null;
  }

  async function submitUserDialog(ev) {
    ev.preventDefault();
    var u = state.editingUser;
    if (!u) return;
    var role = $('editUserRole').value;
    var status = $('editUserStatus').value;
    var payload = { role: role, status: status };

    if (state.isSuper) {
      var instId = role === 'superadmin' ? null : ($('editUserInstitution').value || null);
      if ((role === 'org_admin' || role === 'instructor') && !instId) {
        setStatus('editUserMsg', 'Select an institution for ' + roleLabel(role) + ' accounts.');
        return;
      }
      payload.institutionId = instId;
    }
    if ($('editUserUnlock').checked) payload.unlock = true;

    var btn = $('editUserSave');
    btn.disabled = true;
    setStatus('editUserMsg', 'Saving...');
    try {
      var res = await api('/api/admin/users/' + encodeURIComponent(u.id), { method: 'PATCH', body: payload });
      closeUserDialog();
      showAlert('Saved changes for @' + u.username + '.', 'success');
      // Update the row immediately, then reload the page of users so counts stay exact.
      var updated = res.user;
      if (updated) {
        state.users = state.users.map(function (row) { return row.id === updated.id ? updated : row; });
        renderUsers();
      }
      await loadUsers(false);
      await loadOverview(true);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('editUserMsg', (err && err.message) || 'Could not save the user.');
      btn.disabled = false;
      return;
    }
    btn.disabled = false;
  }

  async function onUserAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-user-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-user-action');
    var id = btn.getAttribute('data-id');
    var u = (state.users || []).filter(function (row) { return row.id === id; })[0];
    if (!u) return;
    if (action === 'edit') { openUserDialog(u); return; }
    if (action === 'unlock') {
      btn.disabled = true;
      try {
        await api('/api/admin/users/' + encodeURIComponent(id), { method: 'PATCH', body: { unlock: true } });
        showAlert('Unlocked @' + u.username + ' and reset the failed sign-in count.', 'success');
        await loadUsers(false);
      } catch (err) {
        handleError(err, 'Could not unlock the account.');
        btn.disabled = false;
      }
    }
  }

  /* ---------------- invitations ---------------- */

  async function loadInvites() {
    var status = $('invStatusFilter').value;
    var path = '/api/admin/invites' + (status ? '?status=' + encodeURIComponent(status) : '');
    try {
      var data = await api(path);
      state.invites = data.invites || [];
      renderInvites();
    } catch (err) {
      handleError(err, 'Could not load invitations.');
    }
  }

  function renderInvites() {
    var list = state.invites || [];
    $('invitesBody').innerHTML = list.map(function (inv) {
      var pending = inv.status === 'pending';
      return '<tr>' +
        '<td><span class="cell-main">' + esc(inv.institutionName || '—') + '</span></td>' +
        '<td>' + (inv.email ? esc(inv.email) : '<span class="muted">Open invitation</span>') + '</td>' +
        '<td>' + roleBadge(inv.role) + '</td>' +
        '<td>' + statusBadge(inv.status) + (inv.usedByUsername ? '<div class="cell-sub">@' + esc(inv.usedByUsername) + '</div>' : '') + '</td>' +
        '<td>' + esc(fmtDate(inv.expiresAt)) + '</td>' +
        '<td>' + esc(shortDate(inv.createdAt)) + (inv.createdByUsername ? '<div class="cell-sub">by @' + esc(inv.createdByUsername) + '</div>' : '') + '</td>' +
        '<td class="actions">' +
          (pending ? '<button type="button" class="btn tiny danger" data-inv-action="revoke" data-id="' + esc(inv.id) + '">Revoke</button>' : '<span class="muted">—</span>') +
        '</td>' +
        '</tr>';
    }).join('');
    $('invitesEmpty').hidden = list.length > 0;
    $('invitesEmpty').textContent = $('invStatusFilter').value
      ? 'No invitations match this status filter.'
      : 'No invitations yet. Create one above and share the link directly.';
  }

  async function submitInvite(ev) {
    ev.preventDefault();
    var institutionId = $('invInstitution').value;
    if (!institutionId) { setStatus('invMsg', 'Create an institution before inviting people.'); return; }
    var role = $('invRole').value;
    if (!state.isSuper && role === 'org_admin') role = 'student';
    var payload = {
      institutionId: institutionId,
      email: $('invEmail').value.trim(),
      role: role,
      expiresDays: Number($('invDays').value || '7')
    };
    var btn = $('invSubmitBtn');
    btn.disabled = true;
    setStatus('invMsg', 'Creating invitation...');
    try {
      var data = await api('/api/admin/invites', { method: 'POST', body: payload });
      $('inviteResult').hidden = false;
      $('inviteUrl').value = data.inviteUrl || '';
      setStatus('inviteCopyMsg', '');
      setStatus('invMsg', 'Invitation created. Copy the link below and share it directly — no email is sent.', true);
      $('invEmail').value = '';
      $('invRole').value = 'student';
      await loadInvites();
      await loadOverview(true);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('invMsg', (err && err.message) || 'Could not create the invitation.');
    }
    btn.disabled = false;
  }

  async function copyInviteLink() {
    var input = $('inviteUrl');
    var text = input ? input.value : '';
    if (!text) { setStatus('inviteCopyMsg', 'No link to copy yet.'); return; }
    var ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (_) { ok = false; }
    if (!ok) {
      try {
        input.focus();
        input.select();
        input.setSelectionRange(0, text.length);
        ok = document.execCommand('copy');
      } catch (_) { ok = false; }
    }
    setStatus('inviteCopyMsg', ok ? 'Copied to clipboard.' : 'Could not copy automatically — select the link and copy it.', ok);
  }

  async function onInviteAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-inv-action]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    if (!window.confirm('Revoke this invitation? The link will stop working immediately.')) return;
    btn.disabled = true;
    try {
      await api('/api/admin/invites/' + encodeURIComponent(id), { method: 'DELETE' });
      showAlert('Invitation revoked.', 'success');
      await loadInvites();
      await loadOverview(true);
    } catch (err) {
      handleError(err, 'Could not revoke the invitation.');
      btn.disabled = false;
    }
  }

  /* ---------------- plan requests ---------------- */

  async function loadPlanRequests() {
    var status = $('prStatusFilter').value;
    var path = '/api/admin/plan-requests' + (status ? '?status=' + encodeURIComponent(status) : '');
    try {
      var data = await api(path);
      state.planRequests = data.requests || [];
      state.canReview = !!data.canReview;
      renderPlanRequests();
      if (!status) {
        var prEl = $('prCount');
        var n = Number(data.pendingCount || 0);
        if (prEl) { prEl.textContent = String(n); prEl.hidden = n === 0; }
      }
    } catch (err) {
      handleError(err, 'Could not load plan requests.');
    }
  }

  function renderPlanRequests() {
    var list = state.planRequests || [];
    $('prNote').textContent = state.isSuper
      ? 'Approve or reject requests submitted from the pricing page. Nothing is charged automatically; approving an Institution or Enterprise request updates the plan or creates the institution.'
      : 'Requests linked to your institution or account. A super admin reviews and approves them; nothing is charged automatically.';
    $('prList').innerHTML = list.map(function (r) {
      var planName = planLabel(r.requestedPlan);
      var isPending = r.status === 'pending';
      var meta = 'Requested ' + esc(fmtDate(r.createdAt));
      if (r.reviewedAt) meta += ' · Reviewed ' + esc(fmtDate(r.reviewedAt)) + (r.reviewerUsername ? ' by @' + esc(r.reviewerUsername) : '');
      var orgLine = '<strong>' + esc(r.organizationName || '—') + '</strong>' +
        (r.institutionName && r.institutionName !== r.organizationName ? ' · Existing institution: ' + esc(r.institutionName) : '') +
        (r.institutionId ? ' <span class="badge info">Upgrade existing institution</span>' : ' <span class="badge">Creates new institution</span>');
      var actions = '';
      if (state.canReview && isPending) {
        actions = '<div class="form-actions">' +
          '<button type="button" class="btn small primary" data-pr-action="approve" data-id="' + esc(r.id) + '">Approve</button>' +
          '<button type="button" class="btn small danger" data-pr-action="reject" data-id="' + esc(r.id) + '">Reject</button>' +
          '</div>';
      }
      return '<article class="plan-request-card">' +
        '<div class="row"><div><strong>' + esc(r.displayName || r.username) + '</strong> <span class="muted">@' + esc(r.username) +
          (r.userEmail ? ' · ' + esc(r.userEmail) : '') + '</span></div>' +
          '<div>' + planBadge(r.requestedPlan) + ' ' + statusBadge(r.status) + '</div></div>' +
        '<p>' + orgLine + '</p>' +
        (r.note ? '<p class="note">' + esc(r.note) + '</p>' : '') +
        '<p class="note">' + meta + '</p>' +
        actions +
        '</article>';
    }).join('');
    $('prEmpty').hidden = list.length > 0;
    $('prEmpty').textContent = $('prStatusFilter').value
      ? 'No plan requests match this status filter.'
      : 'No plan requests have been submitted yet.';
  }

  async function onPlanRequestAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-pr-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-pr-action');
    var id = btn.getAttribute('data-id');
    var req = (state.planRequests || []).filter(function (r) { return r.id === id; })[0];
    if (!req) return;
    var planName = planLabel(req.requestedPlan);
    var question;
    if (action === 'reject') {
      question = 'Reject this ' + planName + ' request from @' + req.username + '?';
    } else if (req.institutionId) {
      question = 'Approve this ' + planName + ' upgrade for ' + (req.institutionName || req.organizationName || 'the institution') +
        '? The institution plan changes immediately. Nothing is charged automatically.';
    } else {
      question = 'Approve this ' + planName + ' request? A new institution "' + (req.organizationName || '') +
        '" will be created with default seats and @' + req.username + ' becomes its organization admin. Nothing is charged automatically.';
    }
    if (!window.confirm(question)) return;
    btn.disabled = true;
    try {
      var res = await api('/api/admin/plan-requests/' + encodeURIComponent(id), { method: 'PATCH', body: { action: action } });
      if (action === 'approve') {
        showAlert('Approved the ' + planName + ' request from @' + req.username + '.' +
          (res.institutionId && !req.institutionId ? ' The institution was created.' : ''), 'success');
      } else {
        showAlert('Rejected the ' + planName + ' request from @' + req.username + '.', 'success');
      }
      await loadPlanRequests();
      await loadOverview(true);
      if (state.isSuper) await loadInstitutions(state.instSearch);
    } catch (err) {
      handleError(err, 'Could not update the plan request.');
      btn.disabled = false;
    }
  }

  /* ---------------- contact messages ---------------- */

  async function loadContactRequests() {
    var status = $('msgStatusFilter').value;
    var path = '/api/admin/contact-requests' + (status ? '?status=' + encodeURIComponent(status) : '');
    try {
      var data = await api(path);
      state.contactRequests = data.requests || [];
      var countEl = $('msgCount');
      var n = Number(data.newCount || 0);
      if (countEl) { countEl.textContent = String(n); countEl.hidden = n === 0; }
      renderContactRequests();
    } catch (err) {
      handleError(err, 'Could not load contact messages.');
    }
  }

  function renderContactRequests() {
    var list = state.contactRequests || [];
    $('msgList').innerHTML = list.map(function (r) {
      var role = r.role ? (CONTACT_ROLE_LABELS[r.role] || r.role) : 'Not specified';
      var meta = 'Received ' + esc(fmtDate(r.createdAt)) + ' · Updated ' + esc(fmtDate(r.updatedAt));
      var actions = '';
      if (r.status === 'new') actions += '<button type="button" class="btn small" data-msg-action="read" data-id="' + esc(r.id) + '">Mark read</button>';
      if (r.status !== 'archived') actions += '<button type="button" class="btn small ghost" data-msg-action="archived" data-id="' + esc(r.id) + '">Archive</button>';
      if (r.status === 'archived') actions += '<button type="button" class="btn small ghost" data-msg-action="read" data-id="' + esc(r.id) + '">Restore</button>';
      var plan = r.plan && r.plan !== 'general' ? planBadge(r.plan) : '<span class="badge">General question</span>';
      return '<article class="plan-request-card">' +
        '<div class="row"><div><strong>' + esc(r.name || 'Unnamed') + '</strong> <span class="muted">&lt;' + esc(r.email || '') + '&gt;</span></div>' +
        '<div>' + plan + ' ' + statusBadge(r.status) + '</div></div>' +
        '<p class="small muted">Role: ' + esc(role) + (r.institutionSize ? ' · Institution: ' + esc(r.institutionSize) : '') + '</p>' +
        '<p class="note" style="white-space:pre-wrap">' + esc(r.message || '') + '</p>' +
        '<p class="note">' + meta + '</p>' +
        (actions ? '<div class="form-actions">' + actions + '</div>' : '') +
        '</article>';
    }).join('');
    $('msgEmpty').hidden = list.length > 0;
    $('msgEmpty').textContent = $('msgStatusFilter').value
      ? 'No contact messages match this status filter.'
      : 'No contact messages have been submitted yet.';
  }

  async function onContactRequestAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-msg-action]') : null;
    if (!btn) return;
    var status = btn.getAttribute('data-msg-action');
    var id = btn.getAttribute('data-id');
    btn.disabled = true;
    try {
      await api('/api/admin/contact-requests/' + encodeURIComponent(id), { method: 'PATCH', body: { status: status } });
      showAlert('Contact message updated.', 'success');
      await loadContactRequests();
    } catch (err) {
      handleError(err, 'Could not update the contact message.');
      btn.disabled = false;
    }
  }

  /* ---------------- community reports ---------------- */

  async function loadDiscussionReports() {
    var status = $('reportStatusFilter').value;
    try {
      var data = await api('/api/admin/discussion-reports' + (status ? '?status=' + encodeURIComponent(status) : ''));
      state.discussionReports = data.reports || [];
      var countEl = $('reportCount');
      var n = Number(data.openCount || 0);
      if (countEl) { countEl.textContent = String(n); countEl.hidden = n === 0; }
      renderDiscussionReports();
    } catch (err) {
      handleError(err, 'Could not load community reports.');
    }
  }

  function renderDiscussionReports() {
    var list = state.discussionReports || [];
    $('reportList').innerHTML = list.map(function (r) {
      var meta = 'Reported ' + esc(fmtDate(r.createdAt));
      if (r.reviewedAt) meta += ' · Reviewed ' + esc(fmtDate(r.reviewedAt)) + (r.reviewerUsername ? ' by @' + esc(r.reviewerUsername) : '');
      var actions = '';
      if (r.status === 'open') {
        actions += '<button type="button" class="btn small ghost" data-report-action="dismiss" data-id="' + esc(r.id) + '">Dismiss</button>';
        if (r.postExists) actions += '<button type="button" class="btn small danger" data-report-action="remove" data-id="' + esc(r.id) + '">Delete post</button>';
      }
      var kindBadge = '<span class="badge">' + (r.postKind === 'solution' ? 'Shared solution' : 'Discussion') + '</span>';
      return '<article class="plan-request-card">' +
        '<div class="row"><div><strong>@' + esc(r.reporterUsername || 'learner') + '</strong> reported a post' +
          (r.problemId ? ' on <a class="link" href="/practice/' + encodeURIComponent(r.problemId) + '" target="_blank" rel="noopener">' + esc(r.problemId) + '</a>' : '') +
        '</div><div>' + kindBadge + ' ' + statusBadge(r.status) + '</div></div>' +
        '<p><strong>' + esc(r.postTitle || '(no title)') + '</strong>' + (r.postAuthor ? ' · by @' + esc(r.postAuthor) : '') +
          (r.postExists ? '' : ' <span class="badge">Post already deleted</span>') + '</p>' +
        (r.postExcerpt ? '<p class="note">' + esc(r.postExcerpt) + '</p>' : '') +
        (r.reason ? '<p class="note">Reporter reason: ' + esc(r.reason) + '</p>' : '<p class="note">No reason given.</p>') +
        '<p class="note">' + meta + '</p>' +
        (actions ? '<div class="form-actions">' + actions + '</div>' : '') +
        '</article>';
    }).join('');
    $('reportEmpty').hidden = list.length > 0;
    $('reportEmpty').textContent = $('reportStatusFilter').value
      ? 'No community reports match this status filter.'
      : 'No community reports have been submitted yet.';
  }

  async function onReportAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-report-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-report-action');
    var id = btn.getAttribute('data-id');
    if (action === 'remove' && !window.confirm('Delete the reported post? This removes it from the problem page for everyone.')) return;
    btn.disabled = true;
    try {
      await api('/api/admin/discussion-reports', { method: 'PATCH', body: { id: id, action: action } });
      showAlert(action === 'remove' ? 'Reported post deleted and report closed.' : 'Report dismissed.', 'success');
      await loadDiscussionReports();
      await loadOverview(true);
    } catch (err) {
      handleError(err, 'Could not update the report.');
      btn.disabled = false;
    }
  }

  /* ---------------- student (India) verification ---------------- */

  async function loadStudentVerifications() {
    var status = $('svAdminStatus').value;
    var path = '/api/admin/student-verifications' + (status ? '?status=' + encodeURIComponent(status) : '');
    try {
      var data = await api(path);
      state.studentVerifications = data.verifications || [];
      renderStudentVerifications();
    } catch (err) {
      handleError(err, 'Could not load student verifications.');
    }
  }

  function renderStudentVerifications() {
    var list = state.studentVerifications || [];
    $('svAdminList').innerHTML = list.map(function (v) {
      var who = v.displayName || v.username || 'Student';
      var meta = 'Requested ' + esc(fmtDate(v.createdAt)) +
        (v.uploadedAt ? ' · Uploaded ' + esc(fmtDate(v.uploadedAt)) : '') +
        (v.purgedAt ? ' · Purged' : '');
      var actions = '';
      if (v.status === 'pending_upload' && v.requestId) {
        actions += '<button type="button" class="btn small" data-sv-action="link" data-id="' + esc(v.requestId) + '">Create upload link</button>';
      }
      if (v.hasUpload && !v.purgedAt) {
        actions += '<button type="button" class="btn small" data-sv-action="view" data-id="' + esc(v.id) + '">Open ID</button>';
        if (v.status === 'pending_review') {
          actions += '<button type="button" class="btn small primary" data-sv-action="approved" data-id="' + esc(v.id) + '">Approve</button>';
          actions += '<button type="button" class="btn small ghost" data-sv-action="rejected" data-id="' + esc(v.id) + '">Reject</button>';
          actions += '<button type="button" class="btn small ghost" data-sv-action="needs_more_info" data-id="' + esc(v.id) + '">Needs info</button>';
        }
        actions += '<button type="button" class="btn small ghost" data-sv-action="purge" data-id="' + esc(v.id) + '">Purge now</button>';
      }
      var note = v.verifiedUntil ? 'Verified until ' + esc(fmtDate(v.verifiedUntil)) : '';
      if (v.reasonCode) note += (note ? ' · ' : '') + 'Reason: ' + esc(String(v.reasonCode).replace(/_/g, ' '));
      return '<article class="plan-request-card">' +
        '<div class="row"><div><strong>' + esc(who) + '</strong> <span class="muted">' + esc(v.email || '') + '</span></div>' +
        '<div>' + statusBadge(v.status) + '</div></div>' +
        '<p class="small muted">' + meta + '</p>' +
        (note ? '<p class="small">' + note + '</p>' : '') +
        (actions ? '<div class="form-actions">' + actions + '</div>' : '') +
        '</article>';
    }).join('');
    $('svAdminEmpty').hidden = list.length > 0;
    $('svAdminEmpty').textContent = $('svAdminStatus').value
      ? 'No student verifications match this status filter.'
      : 'No student verifications have been submitted yet.';
  }

  async function onStudentVerificationAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-sv-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-sv-action');
    var id = btn.getAttribute('data-id');
    btn.disabled = true;
    try {
      if (action === 'link') {
        var data = await api('/api/student-verification/token', { method: 'POST', body: { requestId: id } });
        showAlert('Upload link created: ' + (data.url || ''), 'success');
      } else if (action === 'view') {
        var view = await api('/api/admin/student-verifications/' + encodeURIComponent(id) + '/view');
        window.open(view.url, '_blank', 'noopener');
        showAlert('ID view link opened for 5 minutes.', 'success');
      } else if (action === 'purge') {
        await api('/api/admin/student-verifications/' + encodeURIComponent(id) + '/purge', { method: 'POST', body: {} });
        showAlert('ID document deleted.', 'success');
      } else {
        var reasonCode = '';
        if (action !== 'approved') {
          reasonCode = String(window.prompt('Reason code (not_a_student, name_mismatch, expired_id, unreadable, wrong_country, other):') || '').trim().toLowerCase();
          if (!reasonCode) return;
        }
        await api('/api/admin/student-verifications/' + encodeURIComponent(id) + '/decision', {
          method: 'POST', body: { status: action, reasonCode: reasonCode }
        });
        showAlert('Verification updated.', 'success');
      }
      await loadStudentVerifications();
    } catch (err) {
      handleError(err, 'Could not update the student verification.');
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------------- audit log ---------------- */

  async function loadAudit(resetOffset) {
    if (resetOffset) state.auditOffset = 0;
    var params = new URLSearchParams();
    var q = $('auditQ').value.trim();
    var action = $('auditAction').value;
    if (q) params.set('q', q);
    if (action) params.set('action', action);
    params.set('limit', String(state.auditLimit));
    params.set('offset', String(state.auditOffset));
    try {
      var data = await api('/api/admin/audit?' + params.toString());
      state.auditLogs = data.logs || [];
      state.auditTotal = Number(data.total || 0);
      var sel = $('auditAction');
      var current = sel.value;
      var actions = Array.isArray(data.actions) ? data.actions.slice() : [];
      if (current && actions.indexOf(current) < 0) actions.push(current);
      sel.innerHTML = '<option value="">All actions</option>' + actions.map(function (a) {
        return '<option value="' + esc(a) + '">' + esc(a) + '</option>';
      }).join('');
      sel.value = current;
      renderAudit();
    } catch (err) {
      handleError(err, 'Could not load the audit log.');
    }
  }

  function renderAudit() {
    var list = state.auditLogs || [];
    $('auditBody').innerHTML = list.map(auditRowFull).join('');
    $('auditEmpty').hidden = list.length > 0;
    var start = state.auditTotal === 0 ? 0 : state.auditOffset + 1;
    var end = Math.min(state.auditOffset + state.auditLimit, state.auditTotal);
    $('auditPagerInfo').textContent = 'Showing ' + start + '–' + end + ' of ' + state.auditTotal + ' event(s)';
    $('auditPrev').disabled = state.auditOffset <= 0;
    $('auditNext').disabled = state.auditOffset + state.auditLimit >= state.auditTotal;
  }

  /* ---------------- settings ---------------- */

  async function loadSettings() {
    try {
      var data = await api('/api/admin/settings');
      state.settings = data.settings || {};
      state.deployment = data.deployment || {};
      fillSettings();
      renderDeployment();
      setStatus('settingsMsg', '');
    } catch (err) {
      handleError(err, 'Could not load settings.');
    }
  }

  function fillSettings() {
    var s = state.settings || {};
    $('setSignupEnabled').checked = !!s.signupEnabled;
    $('setRequireInvite').checked = !!s.signupRequireInvite;
    $('setLeaderboardPublic').checked = !!s.leaderboardPublic;
    $('setAllowDomainJoin').checked = !!s.allowDomainAutojoin;
  }

  function renderDeployment() {
    var d = state.deployment || {};
    var providers = Array.isArray(d.sso) ? d.sso : [];
    var links = d.paymentLinksConfigured || {};
    var rows = [];
    providers.forEach(function (p) {
      rows.push('<dt>' + esc(p.label || p.id) + '</dt><dd>' +
        (p.configured ? '<span class="badge success">Configured</span>' : '<span class="badge">Not configured</span>') +
        ' <span class="small muted">' + esc(p.detail || '') + '</span></dd>');
    });
    rows.push('<dt>Turnstile bot check</dt><dd>' +
      (d.turnstileEnabled ? '<span class="badge success">Configured</span>' : '<span class="badge">Not configured</span>') +
      ' <span class="small muted">Keys: TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY</span></dd>');
    rows.push('<dt>Institution payment link</dt><dd>' +
      (links.institution ? '<span class="badge success">Configured</span>' : '<span class="badge">Not configured</span>') +
      ' <span class="small muted">STRIPE_LINK_INSTITUTION</span></dd>');
    rows.push('<dt>Enterprise payment link</dt><dd>' +
      (links.enterprise ? '<span class="badge success">Configured</span>' : '<span class="badge">Not configured</span>') +
      ' <span class="small muted">STRIPE_LINK_ENTERPRISE</span></dd>');
    rows.push('<dt>Sales contact email</dt><dd>' +
      (d.salesEmailConfigured ? '<span class="badge success">Configured</span>' : '<span class="badge">Not configured</span>') +
      ' <span class="small muted">SALES_CONTACT_EMAIL</span></dd>');
    rows.push('<dt>AI coding mentor</dt><dd>' +
      (d.aiMentorConfigured ? '<span class="badge success">Configured</span>' : '<span class="badge">Not configured</span>') +
      ' <span class="small muted">Workers AI binding (AI) or AI_API_URL + AI_API_KEY; falls back to guided hints</span></dd>');
    if (d.signupNote) rows.push('<dt>Signup policy</dt><dd>' + esc(d.signupNote) + '</dd>');
    $('deploymentList').innerHTML = '<dl class="kv">' + rows.join('') + '</dl>' +
      '<p class="small muted" style="margin:10px 0 0">Deployment capabilities are managed by the platform operator through server-side configuration. Change provider credentials there and redeploy; this page cannot enable a provider that has no credentials.</p>';
  }

  async function submitSettings(ev) {
    ev.preventDefault();
    var payload = {
      signup_enabled: $('setSignupEnabled').checked,
      signup_require_invite: $('setRequireInvite').checked,
      leaderboard_public: $('setLeaderboardPublic').checked,
      allow_domain_autojoin: $('setAllowDomainJoin').checked
    };
    var btn = $('settingsSaveBtn');
    btn.disabled = true;
    setStatus('settingsMsg', 'Saving...');
    try {
      var data = await api('/api/admin/settings', { method: 'PATCH', body: payload });
      state.settings = data.settings || payload;
      state.deployment = data.deployment || state.deployment;
      fillSettings();
      renderDeployment();
      var count = Object.keys(data.changes || {}).length;
      setStatus('settingsMsg', count ? 'Saved ' + count + ' change(s).' : 'No changes to save.', true);
      await loadOverview(true);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('settingsMsg', (err && err.message) || 'Could not save settings.');
    }
    btn.disabled = false;
  }

  /* ---------------- events ---------------- */

  function bindEvents() {
    // Sidebar tabs
    var tabs = document.querySelectorAll('#consoleNav .console-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function (ev) {
        var tab = ev.currentTarget.getAttribute('data-tab');
        showAlert('');
        switchTab(tab, false);
      });
    }
    window.addEventListener('hashchange', function () {
      var tab = tabFromHash();
      if (tab !== state.activeTab) { showAlert(''); switchTab(tab, false); }
    });

    $('sideSignout').addEventListener('click', async function () {
      var btn = $('sideSignout');
      btn.disabled = true;
      try { await auth.logout(); } catch (_) { /* ignore */ }
      location.href = '/';
    });

    // Overview
    $('overviewAuditMore').addEventListener('click', function () { switchTab('audit', false); });

    // Institutions
    $('showInstFormBtn').addEventListener('click', function () {
      if ($('instFormCard').hidden) openInstitutionForm(null); else closeInstitutionForm();
    });
    $('instCancelBtn').addEventListener('click', closeInstitutionForm);
    $('instPlan').addEventListener('change', syncInstPlanUI);
    $('instForm').addEventListener('submit', submitInstitution);
    $('instBody').addEventListener('click', onInstitutionAction);
    $('instSearch').addEventListener('input', function () {
      clearTimeout(instSearchTimer);
      instSearchTimer = setTimeout(function () {
        state.instSearch = $('instSearch').value.trim();
        loadInstitutions(state.instSearch);
      }, 250);
    });
    $('instRefresh').addEventListener('click', function () {
      state.instSearch = $('instSearch').value.trim();
      loadInstitutions(state.instSearch);
    });

    // Users
    $('userSearch').addEventListener('input', function () {
      clearTimeout(userSearchTimer);
      userSearchTimer = setTimeout(function () { loadUsers(true); }, 300);
    });
    ['userRoleFilter', 'userStatusFilter', 'userInstFilter'].forEach(function (id) {
      $(id).addEventListener('change', function () { showAlert(''); loadUsers(true); });
    });
    $('usersRefresh').addEventListener('click', function () { loadUsers(false); });
    $('usersPrev').addEventListener('click', function () {
      state.usersOffset = Math.max(0, state.usersOffset - state.usersLimit);
      loadUsers(false);
    });
    $('usersNext').addEventListener('click', function () {
      if (state.usersOffset + state.usersLimit < state.usersTotal) {
        state.usersOffset += state.usersLimit;
        loadUsers(false);
      }
    });
    $('usersBody').addEventListener('click', onUserAction);

    // User dialog
    $('userDialogForm').addEventListener('submit', submitUserDialog);
    $('editUserCancel').addEventListener('click', closeUserDialog);
    $('editUserCancelTop').addEventListener('click', closeUserDialog);
    $('editUserRole').addEventListener('change', updateEditUserHints);
    $('editUserInstitution').addEventListener('change', updateEditUserHints);

    // Invitations
    $('invForm').addEventListener('submit', submitInvite);
    $('inviteCopyBtn').addEventListener('click', copyInviteLink);
    $('invStatusFilter').addEventListener('change', function () { showAlert(''); loadInvites(); });
    $('invitesRefresh').addEventListener('click', function () { loadInvites(); });
    $('invitesBody').addEventListener('click', onInviteAction);

    // Plan requests
    $('prStatusFilter').addEventListener('change', function () { showAlert(''); loadPlanRequests(); });
    $('prList').addEventListener('click', onPlanRequestAction);

    // Contact messages
    $('msgStatusFilter').addEventListener('change', function () { showAlert(''); loadContactRequests(); });
    $('msgList').addEventListener('click', onContactRequestAction);

    // Community reports
    $('reportStatusFilter').addEventListener('change', function () { showAlert(''); loadDiscussionReports(); });
    $('reportsRefresh').addEventListener('click', function () { loadDiscussionReports(); });
    $('reportList').addEventListener('click', onReportAction);

    // Student (India) verification
    $('svAdminStatus').addEventListener('change', function () { showAlert(''); loadStudentVerifications(); });
    $('svAdminList').addEventListener('click', onStudentVerificationAction);

    // Audit
    $('auditQ').addEventListener('input', function () {
      clearTimeout(auditSearchTimer);
      auditSearchTimer = setTimeout(function () { loadAudit(true); }, 300);
    });
    $('auditAction').addEventListener('change', function () { loadAudit(true); });
    $('auditRefresh').addEventListener('click', function () { loadAudit(false); });
    $('auditPrev').addEventListener('click', function () {
      state.auditOffset = Math.max(0, state.auditOffset - state.auditLimit);
      loadAudit(false);
    });
    $('auditNext').addEventListener('click', function () {
      if (state.auditOffset + state.auditLimit < state.auditTotal) {
        state.auditOffset += state.auditLimit;
        loadAudit(false);
      }
    });

    // Settings
    $('settingsForm').addEventListener('submit', submitSettings);
    $('settingsReloadBtn').addEventListener('click', async function () {
      await loadSettings();
      setStatus('settingsMsg', 'Reloaded from the server.', true);
    });
  }

  async function init() {
    if (!auth) {
      showDenied('The account client did not load. Refresh the page and try again.');
      return;
    }
    var session;
    try {
      session = await auth.me(true);
    } catch (err) {
      showDenied('Could not verify your session. Check your connection and try again.');
      return;
    }
    var user = session && session.user ? session.user : null;
    if (!user) {
      showDenied('Sign in with an administrator account to open the admin console.', 'Sign in', '/login?next=' + encodeURIComponent('/admin'));
      return;
    }
    if (user.role !== 'superadmin' && user.role !== 'org_admin') {
      var dest = user.role === 'instructor' || user.role === 'student' ? '/institution' : '/profile';
      var label = user.role === 'instructor' ? 'Open teacher panel' : user.role === 'student' ? 'Open student panel' : 'Open profile';
      showDenied('Your account role (' + (user.roleLabel || user.role) + ') does not have admin console access.', label, dest);
      return;
    }

    state.user = user;
    state.isSuper = user.role === 'superadmin';
    $('adminLoading').hidden = true;
    $('adminApp').hidden = false;
    configureRoleUI();
    renderWho();
    bindEvents();

    await loadInstitutions();
    await loadOverview(true);
    if (state.isSuper) {
      await loadContactRequests();
      await loadDiscussionReports();
    }
    await switchTab(tabFromHash(), true);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
