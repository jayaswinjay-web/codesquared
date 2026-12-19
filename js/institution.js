/* Institution panel: teacher/staff console (instructor, org_admin, superadmin) and student panel. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };
  var PLAYGROUND_URL = (window.CodeSquared && window.CodeSquared.PLAYGROUND_URL) || 'https://playgroundofcodesquared.pages.dev/';

  var ROLE_LABELS = { superadmin: 'Super admin', org_admin: 'Organization admin', instructor: 'Teacher', student: 'Student' };
  var PLAN_LABELS = { single_user: 'Single User', institution: 'Institution', enterprise: 'Enterprise' };
  var ALL_TABS = ['overview', 'classes', 'assignments', 'members'];

  var TAB_META = {
    overview: {
      title: 'Institution overview',
      sub: 'Your institution, plan limits, and recent classes. Members, classes, assignments and batches are stored in your institution workspace.'
    },
    classes: {
      title: 'Classes',
      sub: 'Create a class, share its join code, manage the roster, and review class assignments.'
    },
    assignments: {
      title: 'Assignments',
      sub: 'Assign practice problems to one of your classes or to every student in the institution, then track completion from synced progress.'
    },
    members: {
      title: 'Members',
      sub: 'Everyone in this institution. Invite new people and change roles from the admin console.'
    }
  };

  var state = {
    user: null, role: '', isSuper: false, isOrgAdmin: false, staff: false,
    institutionId: '', institution: null, limits: null, plan: '', planBlocked: false, planMessage: '',
    instOverview: null, overview: null,
    activeTab: '', staffEventsBound: false, studentEventsBound: false,
    classes: [], classesLoaded: false, activeClassId: null, activeClass: null, editingClassId: null,
    assignments: [], editingAssignmentId: null,
    members: [], student: null,
    problems: null, problemsLoading: null
  };

  var memberSearchTimer = null;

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
    var cls = s === 'active' ? 'success' : (s === 'disabled' || s === 'suspended') ? 'danger' : s === 'archived' ? 'warn' : '';
    return '<span class="badge ' + cls + '">' + esc(s) + '</span>';
  }

  function statCard(label, value, dot, hint) {
    return '<div class="stat-card">' +
      '<div class="stat-label"><span class="stat-dot ' + (dot || '') + '" aria-hidden="true"></span>' + esc(label) + '</div>' +
      '<div class="stat-value">' + esc(value) + '</div>' +
      (hint ? '<div class="stat-hint">' + esc(hint) + '</div>' : '') +
      '</div>';
  }

  function progressBar(solved, total, width) {
    var pct = total > 0 ? Math.max(0, Math.min(100, Math.round((solved / total) * 100))) : 0;
    return '<div class="progress-track" style="width:' + (width || 120) + 'px" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '">' +
      '<div class="progress-fill' + (pct >= 100 ? ' done' : '') + '" style="width:' + pct + '%"></div></div>';
  }

  function setStatus(id, text, ok) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function showGlobalAlert(text, kind) {
    var el = $('globalAlert');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.className = 'alert ' + (kind === 'success' ? 'success' : kind === 'warn' ? 'warn' : kind === 'info' ? 'info' : 'error');
    el.textContent = text;
  }

  function goLogin() {
    var next = location.pathname + location.search;
    location.href = '/login?next=' + encodeURIComponent(next);
  }

  async function api(path, opts) {
    try {
      return await auth.api(path, opts);
    } catch (err) {
      if (err && err.status === 401) goLogin();
      throw err;
    }
  }

  function handleError(err, fallback) {
    if (err && err.status === 401) { goLogin(); return; }
    showGlobalAlert((err && err.message) || fallback || 'Something went wrong.', 'error');
  }

  function withInstitution(path) {
    if (!state.isSuper || !state.institutionId) return path;
    return path + (path.indexOf('?') >= 0 ? '&' : '?') + 'institutionId=' + encodeURIComponent(state.institutionId);
  }

  function tabFromHash() {
    var h = String(location.hash || '').replace(/^#/, '').trim().toLowerCase();
    return ALL_TABS.indexOf(h) >= 0 ? h : 'overview';
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* fall through */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* ---------------- problem catalog (optional titles) ---------------- */

  function loadProblems() {
    if (state.problems) return Promise.resolve(state.problems);
    if (state.problemsLoading) return state.problemsLoading;
    state.problemsLoading = fetch('/data/problems.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; })
      .then(function (data) {
        state.problems = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
        state.problemsLoading = null;
        return state.problems;
      });
    return state.problemsLoading;
  }

  function problemChip(pid) {
    var id = String(pid || '');
    if (!id) return '';
    var p = state.problems ? state.problems[id] : null;
    var title = p && p.title ? String(p.title) : '';
    var label = title ? (id + ' · ' + title) : id;
    return '<a class="badge mono" style="text-decoration:none" href="/problem?id=' + encodeURIComponent(id) + '" title="' + esc(title || 'Open problem ' + id) + '">' + esc(label) + '</a>';
  }

  /* ---------------- denied / picker ---------------- */

  function showDenied(title, text, links) {
    $('instLoading').hidden = true;
    $('instSelect').hidden = true;
    $('studentPanel').hidden = true;
    $('staffApp').hidden = true;
    $('instDenied').hidden = false;
    $('deniedTitle').textContent = title;
    $('deniedText').textContent = text;
    var box = $('deniedLinks');
    box.innerHTML = '';
    (links || []).forEach(function (l) {
      var a = document.createElement('a');
      a.className = 'btn' + (l.primary ? ' primary' : '');
      a.href = l.href;
      a.textContent = l.label;
      box.appendChild(a);
    });
  }

  function showInstitutionPicker(list) {
    $('instLoading').hidden = true;
    $('staffApp').hidden = true;
    $('studentPanel').hidden = true;
    $('instSelect').hidden = false;
    $('selectList').innerHTML = (list || []).map(function (i) {
      var seats = (i.seatLimit === null || i.seatLimit === undefined)
        ? esc(i.seatsUsed || 0) + ' member(s) · unlimited seats'
        : esc(i.seatsUsed || 0) + ' / ' + esc(i.seatLimit) + ' seats';
      return '<button type="button" class="class-card class-card-btn" data-pick-inst="' + esc(i.id) + '">' +
        '<span style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start">' +
          '<span style="font-weight:600;font-size:15.5px">' + esc(i.name) + '</span>' +
          '<span>' + planBadge(i.plan) + ' ' + statusBadge(i.status) + '</span>' +
        '</span>' +
        '<span class="class-meta" style="display:block">Slug: ' + esc(i.slug) + '</span>' +
        '<span class="class-stats">' +
          '<span class="badge">' + seats + '</span>' +
          '<span class="badge">' + esc(i.classCount || 0) + ' class(es)</span>' +
        '</span>' +
        '</button>';
    }).join('');
    $('selectEmpty').hidden = (list || []).length > 0;
  }

  /* ---------------- init ---------------- */

  async function init() {
    if (!auth) {
      showDenied('The account client did not load', 'Refresh the page and try again.', []);
      return;
    }
    var session = null;
    try { session = await auth.me(true); } catch (_) { session = null; }
    if (!session || session.ok === false) {
      var msg = (session && session.error) ? session.error : 'Could not verify your session.';
      showDenied('Could not verify your session', msg + ' Check your connection and refresh the page.', [
        { label: 'Retry', href: location.href, primary: true }
      ]);
      return;
    }
    var user = session.user;
    if (!user) {
      showDenied('Sign in to open your panel',
        'Teacher and student panels require an account. Sign in or create one, then return to this page.',
        [
          { label: 'Sign in', href: '/login?next=' + encodeURIComponent(location.pathname + location.search), primary: true },
          { label: 'Create account', href: '/login?mode=register' }
        ]);
      return;
    }

    state.user = user;
    state.role = user.role;
    state.isSuper = user.role === 'superadmin';
    state.isOrgAdmin = user.role === 'org_admin';
    state.staff = ['superadmin', 'org_admin', 'instructor'].indexOf(user.role) >= 0;

    loadProblems().then(function () {
      if (state.student) renderStudent();
      if (state.staff && state.activeClass) renderClassDetail();
      if (state.staff && state.assignments.length) renderAssignments();
    });

    if (state.staff) await initStaff();
    else await initStudent();
  }

  /* ================= STAFF PANEL ================= */

  async function initStaff() {
    var urlInst = '';
    try { urlInst = new URLSearchParams(location.search).get('institutionId') || ''; } catch (_) {}
    state.institutionId = urlInst || state.user.institutionId || '';

    var data;
    try {
      var path = '/api/institution/overview' + (state.isSuper && urlInst ? '?institutionId=' + encodeURIComponent(urlInst) : '');
      data = await api(path);
    } catch (err) {
      if (err && err.status === 401) return;
      $('instLoading').hidden = true;
      var links = [];
      if (state.isSuper || state.isOrgAdmin) links.push({ label: 'Open admin console', href: '/admin', primary: true });
      else links.push({ label: 'Go to my profile', href: '/profile', primary: true });
      links.push({ label: 'View plans', href: '/pricing' });
      var text = (err && err.message) || 'Could not load your institution.';
      if (err && err.status === 403) {
        text += ' If your institution was suspended, contact a platform administrator. If you are a teacher, ask your organization admin to check your membership.';
      }
      showDenied('Panel unavailable', text, links);
      return;
    }

    if (data.selectInstitution) {
      showInstitutionPicker(data.institutions || []);
      bindPickerEvents();
      return;
    }

    state.instOverview = data;
    state.institution = data.institution;
    state.limits = data.limits;
    state.institutionId = data.institution.id;
    state.plan = data.institution.plan;

    $('instLoading').hidden = true;
    $('staffApp').hidden = false;
    configureStaffUI();
    renderWho();
    bindStaffEvents();
    renderStaffOverview();
    await loadTeacherOverview(false);
    await switchTab(tabFromHash(), true);
  }

  function bindPickerEvents() {
    if (state.pickerBound) return;
    state.pickerBound = true;
    $('selectList').addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-pick-inst]') : null;
      if (!btn) return;
      location.href = '/institution?institutionId=' + encodeURIComponent(btn.getAttribute('data-pick-inst'));
    });
  }

  function configureStaffUI() {
    var adminLike = state.isSuper || state.isOrgAdmin;
    $('staffAdminLink').hidden = !adminLike;
    $('staffInviteLink').hidden = !adminLike;
    var tabs = document.querySelectorAll('#consoleNav .console-tab');
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].getAttribute('data-tab') === 'classes' && !state.staff) tabs[i].hidden = true;
    }
  }

  function renderWho() {
    var u = state.user;
    var instName = state.institution ? state.institution.name : '';
    $('whoBox').innerHTML =
      '<strong>' + esc(u.displayName || u.username) + '</strong>' +
      '<span>@' + esc(u.username) + '</span>' +
      '<div class="meta" style="margin-top:6px">' + roleBadge(u.role) +
        (instName ? ' <span class="badge info">' + esc(instName) + '</span>' : '') +
      '</div>';
  }

  function renderTabHeader(tab) {
    var meta = TAB_META[tab] || TAB_META.overview;
    $('tabTitle').textContent = meta.title;
    var sub = meta.sub;
    if (tab !== 'overview' && state.limits) {
      sub += state.limits.maxClassesPerTeacher === null
        ? ' Plan limits: unlimited classes and students.'
        : ' Plan limits: ' + state.limits.maxClassesPerTeacher + ' active classes per teacher and ' + state.limits.maxStudentsPerClass + ' students per class.';
    }
    $('tabSub').textContent = sub;
    var plan = state.plan || (state.institution && state.institution.plan);
    $('tabActions').innerHTML = (plan ? planBadge(plan) + ' ' : '') + roleBadge(state.role);
  }

  function setPlanState(blocked, message) {
    state.planBlocked = !!blocked;
    state.planMessage = message || '';
    var html = '';
    if (blocked) {
      html = '<strong>Teacher tools are not enabled on this plan.</strong> ' +
        esc(message || 'Teacher tools require an Institution or Enterprise plan. Ask a platform administrator to activate an institution plan.') +
        ' <a class="link" href="/pricing">Compare plans</a> — an organization admin or platform administrator can request a plan change from the pricing page.';
    }
    ['classPlanBlocked', 'assignPlanBlocked'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.innerHTML = html;
      el.hidden = !blocked;
    });
    $('showClassFormBtn').disabled = !!blocked;
    if (blocked) {
      $('classFormCard').hidden = true;
      $('assignmentFormCard').hidden = true;
      state.editingClassId = null;
      state.editingAssignmentId = null;
    } else {
      $('assignmentFormCard').hidden = false;
    }
  }

  async function loadTeacherOverview(silent) {
    try {
      var data = await api(withInstitution('/api/teacher/overview'));
      state.overview = data;
      state.plan = data.plan || state.plan;
      state.limits = data.limits || state.limits;
      setPlanState(false, '');
      renderStaffOverview();
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      if (err && err.status === 402) {
        state.overview = null;
        setPlanState(true, err.message);
        renderStaffOverview();
        return;
      }
      if (!silent) showGlobalAlert((err && err.message) || 'Could not load teacher tools.', 'error');
    }
  }

  async function refreshInstOverview(silent) {
    try {
      var data = await api(withInstitution('/api/institution/overview'));
      if (data && data.ok && data.institution) {
        state.instOverview = data;
        state.institution = data.institution;
        state.limits = data.limits || state.limits;
        renderStaffOverview();
      }
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      if (!silent) handleError(err, 'Could not refresh the overview.');
    }
  }

  function renderStaffOverview() {
    var ov = state.instOverview;
    var inst = state.institution;
    if (!ov || !inst) return;
    var s = ov.stats || {};
    var members = Number(s.members || 0);
    var unlimited = inst.seatLimit === null || inst.seatLimit === undefined;
    var seatValue = unlimited ? String(members) : (members + ' / ' + inst.seatLimit);
    var seatDot = (!unlimited && members >= Number(inst.seatLimit)) ? 'red' : (unlimited ? 'green' : '');
    $('staffStats').innerHTML =
      statCard('Members', members, 'green', (s.staff || 0) + ' teacher / staff account(s)') +
      statCard('Classes', s.classes || 0, '', 'Institution-wide') +
      statCard('Assignments', s.assignments || 0, 'amber', 'Posted so far') +
      statCard('Average XP', s.averageXp || 0, 'purple', 'Across all members') +
      statCard('Seats used', seatValue, seatDot, unlimited ? 'Unlimited seats on Enterprise' : 'Plan seat allowance');

    var seats = unlimited ? (members + ' used · unlimited') : (members + ' used of ' + inst.seatLimit);
    var domains = (inst.domains || []).length
      ? (inst.domains || []).map(function (d) { return '<span class="badge mono">' + esc(d) + '</span>'; }).join(' ')
      : '<span class="muted">No email domains configured</span>';
    var limitsTxt = state.limits
      ? (state.limits.maxClassesPerTeacher === null
          ? 'Unlimited classes and students (Enterprise)'
          : state.limits.maxClassesPerTeacher + ' active classes per teacher · ' + state.limits.maxStudentsPerClass + ' students per class')
      : '—';
    var block = '';
    if (state.planBlocked) {
      block = '<div class="alert warn" style="margin-top:0"><strong>Teacher tools are locked on this plan.</strong> ' +
        esc(state.planMessage || 'Ask a platform administrator to activate an Institution or Enterprise plan.') +
        ' <a class="link" href="/pricing">View plans</a></div>';
    }
    $('staffInstitutionCard').innerHTML = block +
      '<div class="console-card-head">' +
        '<div><h2>' + esc(inst.name) + '</h2>' +
        '<p>Slug: <span class="mono">' + esc(inst.slug) + '</span> · Created ' + esc(shortDate(inst.createdAt)) + '</p></div>' +
        '<div>' + planBadge(inst.plan) + ' ' + statusBadge(inst.status) + (ov.ssoEnabled ? ' <span class="badge info">SSO available</span>' : '') + '</div>' +
      '</div>' +
      '<dl class="kv">' +
        '<dt>Plan limits</dt><dd>' + esc(limitsTxt) + '</dd>' +
        '<dt>Seats</dt><dd>' + esc(seats) + '</dd>' +
        '<dt>Email domains</dt><dd>' + domains + '</dd>' +
        '<dt>SSO-only sign-in</dt><dd>' + (inst.ssoRequired ? '<span class="badge success">Required</span>' : 'Optional') + '</dd>' +
        '<dt>Domain auto-join</dt><dd>' + (ov.domainAutoJoinEnabled ? '<span class="badge success">Enabled</span>' : 'Disabled') + '</dd>' +
      '</dl>' +
      '<div class="quick-links">' +
        '<a class="btn small" href="/profile">My profile</a>' +
        (state.isSuper ? '<a class="btn small" href="/admin#institutions">Manage institution</a>'
          : state.isOrgAdmin ? '<a class="btn small" href="/admin">Admin console</a>' : '') +
        '<a class="btn small ghost" href="/pricing">Plans</a>' +
      '</div>';

    var recent = (state.overview && state.overview.classes) ? state.overview.classes : [];
    $('staffRecentClasses').innerHTML = recent.map(function (c) { return classCardHtml(c, true); }).join('');
    var recentEmpty = $('staffRecentEmpty');
    if (recent.length) {
      recentEmpty.hidden = true;
    } else {
      recentEmpty.hidden = false;
      if (state.planBlocked) {
        recentEmpty.innerHTML = '<strong>Teacher tools are locked on this plan</strong>Classes and assignments unlock with an Institution or Enterprise plan. <a class="link" href="/pricing">Compare plans</a>.';
      } else if (state.overview) {
        recentEmpty.innerHTML = '<strong>No classes yet</strong>Create your first class from the Classes tab to get a join code and start assigning practice problems.';
      } else {
        recentEmpty.innerHTML = '<strong>Recent classes unavailable</strong>Could not load classes right now. Open the Classes tab to retry.';
      }
    }
    renderTabHeader(state.activeTab || 'overview');
  }

  function classCardHtml(c, clickable) {
    var inner =
      '<span style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start">' +
        '<span style="font-weight:600;font-size:15.5px">' + esc(c.name) + '</span>' +
        statusBadge(c.status || 'active') +
      '</span>' +
      '<span class="class-meta" style="display:block">' + (c.subject ? esc(c.subject) + ' · ' : '') + 'Teacher: ' + esc(c.teacherName || '—') + '</span>' +
      (c.description ? '<span class="class-meta" style="display:block">' + esc(c.description) + '</span>' : '') +
      '<span class="class-stats">' +
        '<span class="badge">' + esc(c.studentCount || 0) + ' student(s)</span>' +
        '<span class="badge">' + esc(c.assignmentCount || 0) + ' assignment(s)</span>' +
        (c.createdAt ? '<span class="badge">Created ' + esc(shortDate(c.createdAt)) + '</span>' : '') +
      '</span>';
    if (clickable) {
      return '<button type="button" class="class-card class-card-btn' + (state.activeClassId === c.id ? ' active-class' : '') +
        '" data-open-class="' + esc(c.id) + '">' + inner + '</button>';
    }
    return '<article class="class-card' + (state.activeClassId === c.id ? ' active-class' : '') + '">' + inner + '</article>';
  }

  async function switchTab(tab, initial) {
    if (ALL_TABS.indexOf(tab) < 0) tab = 'overview';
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
    renderTabHeader(tab);
    try { history.replaceState(null, '', location.pathname + location.search + '#' + tab); } catch (_) {}
    if (!initial) showGlobalAlert('');

    if (tab === 'overview') {
      if (!initial) {
        await refreshInstOverview(true);
        await loadTeacherOverview(true);
      }
    } else if (tab === 'classes') {
      await loadClasses();
    } else if (tab === 'assignments') {
      await ensureClassOptions();
      await loadAssignments();
    } else if (tab === 'members') {
      await loadMembers();
    }
  }

  /* ---------------- classes ---------------- */

  async function ensureClassOptions() {
    if (state.classesLoaded || state.planBlocked) {
      populateAssignmentClassSelect();
      return;
    }
    try {
      var data = await api(withInstitution('/api/teacher/classes'));
      state.classes = data.classes || [];
      state.classesLoaded = true;
      state.plan = data.plan || state.plan;
      state.limits = data.limits || state.limits;
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      if (err && err.status === 402) {
        setPlanState(true, err.message);
        renderTabHeader(state.activeTab);
      }
    }
    populateAssignmentClassSelect();
  }

  async function loadClasses() {
    if (state.planBlocked) { renderPlanBlockedClasses(); return; }
    try {
      var data = await api(withInstitution('/api/teacher/classes'));
      state.classes = data.classes || [];
      state.classesLoaded = true;
      state.plan = data.plan || state.plan;
      state.limits = data.limits || state.limits;
      renderClasses();
      populateAssignmentClassSelect();
      if (state.activeClassId) {
        var exists = state.classes.some(function (c) { return c.id === state.activeClassId; });
        if (exists) await loadClassDetail(state.activeClassId, true);
        else closeClassDetail();
      }
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      if (err && err.status === 402) {
        renderPlanBlockedClasses();
        return;
      }
      $('classGrid').innerHTML = '';
      $('classesEmpty').hidden = false;
      $('classesEmpty').innerHTML = '<strong>Could not load classes</strong>' + esc((err && err.message) || 'Try refreshing the page.');
    }
  }

  function renderPlanBlockedClasses() {
    closeClassDetail();
    $('classGrid').innerHTML = '';
    $('classesEmpty').hidden = false;
    $('classesEmpty').innerHTML = '<strong>Teacher tools are not enabled on this plan</strong>Classes and assignments unlock on the Institution or Enterprise plan. <a class="link" href="/pricing">Compare plans</a>.';
    $('showClassFormBtn').disabled = true;
    $('classFormCard').hidden = true;
  }

  function renderClasses() {
    var list = state.classes || [];
    $('classGrid').innerHTML = list.map(function (c) { return classCardHtml(c, true); }).join('');
    var empty = $('classesEmpty');
    if (list.length) {
      empty.hidden = true;
    } else {
      empty.hidden = false;
      empty.innerHTML = '<strong>No classes yet</strong>Use "New class" to create one. Students join with the class join code you share.';
    }
  }

  function closeClassDetail() {
    state.activeClassId = null;
    state.activeClass = null;
    var el = $('classDetail');
    if (el) el.hidden = true;
  }

  async function openClass(id) {
    if (!id) return;
    state.activeClassId = id;
    state.activeClass = null;
    $('classDetail').hidden = true;
    renderClasses();
    await loadClassDetail(id, false);
    var el = $('classDetail');
    if (el && !el.hidden && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function goToClass(id) {
    if (!id) return;
    state.activeClassId = id;
    state.activeClass = null;
    await switchTab('classes', false);
    var el = $('classDetail');
    if (el && !el.hidden && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function loadClassDetail(id, silent) {
    try {
      var data = await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(id)));
      if (state.activeClassId !== id) return;
      state.activeClass = data;
      renderClassDetail();
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      if (err && err.status === 402) {
        setPlanState(true, err.message);
        renderPlanBlockedClasses();
        renderTabHeader(state.activeTab);
        return;
      }
      $('classDetail').hidden = true;
      state.activeClass = null;
      if (err && (err.status === 404 || err.status === 403)) {
        state.activeClassId = null;
        renderClasses();
      }
      if (!silent || (err && err.status !== 404)) {
        showGlobalAlert((err && err.message) || 'Could not load the class.', 'error');
      }
    }
  }

  function classAssignmentHtml(a) {
    var st = a.stats || {};
    var problems = a.problemIds || [];
    var chips = problems.slice(0, 12).map(problemChip).join(' ');
    if (problems.length > 12) chips += ' <span class="small muted">+' + (problems.length - 12) + ' more</span>';
    var actions = state.planBlocked ? '' :
      '<div class="meta-row" style="margin-top:9px">' +
        '<button type="button" class="btn tiny" data-assignment-action="edit" data-id="' + esc(a.id) + '">Edit</button>' +
        '<button type="button" class="btn tiny" data-assignment-action="refresh" data-id="' + esc(a.id) + '">Refresh stats</button>' +
        '<button type="button" class="btn tiny danger" data-assignment-action="delete" data-id="' + esc(a.id) + '">Delete</button>' +
      '</div>';
    return '<div class="assignment-item">' +
      '<div class="top">' +
        '<h4>' + esc(a.title) + '</h4>' +
        '<span class="badge ' + (st.completionRate >= 100 && Number(st.totalStudents || 0) > 0 ? 'success' : 'info') + '">' +
          esc(st.completedStudents || 0) + ' / ' + esc(st.totalStudents || 0) + ' completed</span>' +
      '</div>' +
      '<p>' + (a.dueDate ? 'Due ' + esc(String(a.dueDate).slice(0, 10)) + ' · ' : '') +
        esc(problems.length || st.totalProblems || 0) + ' problem(s) · ' + esc(st.completionRate || 0) + '% complete</p>' +
      (chips ? '<div class="meta-row">' + chips + '</div>' : '') +
      actions +
      '</div>';
  }

  function renderClassDetail() {
    var data = state.activeClass;
    if (!data || !data.class) { closeClassDetail(); return; }
    var cls = data.class;
    var students = data.students || [];
    var assignments = data.assignments || [];
    $('classDetail').hidden = false;
    $('classDetailTitle').textContent = cls.name;
    $('classDetailMeta').textContent = (cls.subject ? cls.subject + ' · ' : '') +
      'Teacher: ' + (cls.teacherName || '—') +
      (cls.createdAt ? ' · Created ' + shortDate(cls.createdAt) : '') +
      (cls.updatedAt ? ' · Updated ' + shortDate(cls.updatedAt) : '');
    $('classDetailBadges').innerHTML =
      (cls.status === 'archived' ? '<span class="badge warn">archived</span>' : '<span class="badge success">active</span>') +
      ' <span class="badge">' + esc(students.length) + ' student(s)</span>' +
      ' <span class="badge">' + esc(assignments.length) + ' assignment(s)</span>';
    $('classJoinCode').textContent = cls.joinCode || '—';
    setStatus('joinCodeMsg', '');
    setStatus('classAddMsg', '');
    $('classArchiveBtn').textContent = cls.status === 'archived' ? 'Restore class' : 'Archive class';
    $('classAddForm').hidden = cls.status === 'archived';

    $('classRoster').innerHTML = students.map(function (s) {
      return '<li>' +
        '<div class="who">' +
          '<strong>' + esc(s.displayName || s.username) + '</strong>' +
          '<span>@' + esc(s.username) + (s.email ? ' · ' + esc(s.email) : '') + '</span>' +
          '<div class="roster-meta">' +
            '<span class="badge">' + esc(s.solvedCount || 0) + ' solved</span>' +
            '<span class="badge">' + esc(s.xp || 0) + ' XP</span>' +
            (s.status && s.status !== 'active' ? '<span class="badge danger">' + esc(s.status) + '</span>' : '') +
            (s.joinedAt ? '<span class="badge">Added ' + esc(shortDate(s.joinedAt)) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn tiny danger" data-remove-student="' + esc(s.id) + '" data-student-name="' + esc(s.displayName || s.username) + '">Remove</button>' +
        '</li>';
    }).join('');
    $('classRosterEmpty').hidden = students.length > 0;
    $('classAssignmentList').innerHTML = assignments.map(classAssignmentHtml).join('');
    $('classAssignmentsEmpty').hidden = assignments.length > 0;
  }

  function openClassForm(cls) {
    if (state.planBlocked) return;
    state.editingClassId = cls ? cls.id : null;
    $('classFormTitle').textContent = cls ? 'Edit class' : 'Create a class';
    $('classSubmitBtn').textContent = cls ? 'Save changes' : 'Create class';
    $('className').value = cls ? (cls.name || '') : '';
    $('classSubject').value = cls ? (cls.subject || '') : '';
    $('classDescription').value = cls ? (cls.description || '') : '';
    setStatus('classFormMsg', '');
    $('classFormCard').hidden = false;
    if ($('classFormCard').scrollIntoView) $('classFormCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    $('className').focus();
  }

  function closeClassForm() {
    state.editingClassId = null;
    $('classFormCard').hidden = true;
    $('classForm').reset();
    setStatus('classFormMsg', '');
  }

  async function submitClassForm(ev) {
    ev.preventDefault();
    if (state.planBlocked) { setStatus('classFormMsg', 'Teacher tools are not enabled on this plan.'); return; }
    var name = $('className').value.replace(/\s+/g, ' ').trim();
    if (name.length < 2) { setStatus('classFormMsg', 'Class name must be at least 2 characters.'); $('className').focus(); return; }
    var payload = {
      name: name,
      subject: $('classSubject').value.trim(),
      description: $('classDescription').value.trim()
    };
    var editingId = state.editingClassId;
    var btn = $('classSubmitBtn');
    btn.disabled = true;
    setStatus('classFormMsg', editingId ? 'Saving...' : 'Creating...');
    var savedId = editingId;
    try {
      if (editingId) {
        await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(editingId)), { method: 'PATCH', body: payload });
      } else {
        var res = await api(withInstitution('/api/teacher/classes'), { method: 'POST', body: payload });
        savedId = res && res.class ? res.class.id : '';
      }
      closeClassForm();
      showGlobalAlert(editingId ? 'Class updated.' : 'Class "' + name + '" created. Share its join code with students.', 'success');
      state.activeClassId = savedId || state.activeClassId;
      await loadClasses();
      await refreshInstOverview(true);
      var el = $('classDetail');
      if (el && !el.hidden && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('classFormMsg', (err && err.message) || 'Could not save the class.');
    }
    btn.disabled = false;
  }

  async function submitAddMember(ev) {
    ev.preventDefault();
    if (!state.activeClassId) return;
    var identifier = $('classAddIdentifier').value.trim();
    if (!identifier) { setStatus('classAddMsg', 'Enter a student username or email.'); $('classAddIdentifier').focus(); return; }
    var btn = $('classAddBtn');
    btn.disabled = true;
    setStatus('classAddMsg', 'Adding...');
    try {
      await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(state.activeClassId)), {
        method: 'POST', body: { action: 'add_member', identifier: identifier }
      });
      $('classAddIdentifier').value = '';
      await loadClasses();
      setStatus('classAddMsg', 'Student added to the class.', true);
      await refreshInstOverview(true);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('classAddMsg', (err && err.message) || 'Could not add the student.');
    }
    btn.disabled = false;
  }

  async function removeClassStudent(userId, name) {
    if (!state.activeClassId) return;
    try {
      await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(state.activeClassId)), {
        method: 'POST', body: { action: 'remove_member', userId: userId }
      });
      showGlobalAlert(name + ' was removed from the class. Their account and progress are unchanged.', 'success');
      await loadClasses();
      await refreshInstOverview(true);
    } catch (err) {
      handleError(err, 'Could not remove the student.');
    }
  }

  async function regenerateJoinCode() {
    if (!state.activeClassId || !state.activeClass) return;
    var name = state.activeClass.class.name;
    if (!window.confirm('Regenerate the join code for "' + name + '"? The old code stops working immediately.')) return;
    try {
      await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(state.activeClassId)), {
        method: 'POST', body: { action: 'regenerate_code' }
      });
      await loadClasses();
      setStatus('joinCodeMsg', 'New join code generated.', true);
    } catch (err) {
      handleError(err, 'Could not regenerate the join code.');
    }
  }

  async function toggleClassArchive() {
    if (!state.activeClassId || !state.activeClass) return;
    var cls = state.activeClass.class;
    var next = cls.status === 'archived' ? 'active' : 'archived';
    var question = next === 'archived'
      ? 'Archive "' + cls.name + '"? Students can no longer join with its code. You can restore it later.'
      : 'Restore "' + cls.name + '"? Students will be able to join with its code again.';
    if (!window.confirm(question)) return;
    try {
      await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(state.activeClassId)), {
        method: 'PATCH', body: { status: next }
      });
      showGlobalAlert(next === 'archived' ? 'Class archived.' : 'Class restored.', 'success');
      await loadClasses();
      await refreshInstOverview(true);
    } catch (err) {
      handleError(err, 'Could not update the class.');
    }
  }

  async function deleteActiveClass() {
    if (!state.activeClassId || !state.activeClass) return;
    var name = state.activeClass.class.name;
    if (!window.confirm('Delete class "' + name + '"? This removes the class and its roster. Assignments for this class are deleted too.')) return;
    try {
      await api(withInstitution('/api/teacher/classes/' + encodeURIComponent(state.activeClassId)), { method: 'DELETE' });
      closeClassDetail();
      showGlobalAlert('Class "' + name + '" deleted.', 'success');
      await loadClasses();
      await refreshInstOverview(true);
    } catch (err) {
      handleError(err, 'Could not delete the class.');
    }
  }

  /* ---------------- assignments ---------------- */

  function populateAssignmentClassSelect() {
    var sel = $('assignmentClass');
    if (!sel) return;
    var isInstructor = state.role === 'instructor';
    var classes = state.classes || [];
    var opts = [];
    opts.push(isInstructor ? '<option value="">Select a class…</option>' : '<option value="">All students in the institution</option>');
    classes.forEach(function (c) {
      opts.push('<option value="' + esc(c.id) + '">' + esc(c.name) + (c.status === 'archived' ? ' (archived)' : '') + '</option>');
    });
    var prev = sel.value;
    sel.innerHTML = opts.join('');
    if (state.editingAssignmentId) return;
    var hasPrev = false;
    for (var i = 0; i < sel.options.length; i++) { if (sel.options[i].value === prev) { hasPrev = true; break; } }
    if (hasPrev) sel.value = prev;
    if (isInstructor) {
      $('assignmentClassHint').textContent = classes.length
        ? 'Only students in the selected class see this assignment.'
        : 'You do not have a class yet. Create one on the Classes tab before assigning work.';
    } else {
      $('assignmentClassHint').textContent = 'Choose all students to assign to every active student in the institution, or pick a single class.';
    }
  }

  async function loadAssignments() {
    try {
      var data = await api(withInstitution('/api/institution/assignments'));
      state.assignments = data.assignments || [];
      renderAssignments();
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      $('assignmentsList').innerHTML = '';
      $('assignmentsEmpty').hidden = false;
      $('assignmentsEmpty').innerHTML = '<strong>Could not load assignments</strong>' + esc((err && err.message) || 'Try refreshing.');
    }
  }

  function assignmentCardHtml(a) {
    var st = a.stats || {};
    var problems = a.problemIds || [];
    var done = st.completionRate >= 100 && Number(st.totalStudents || 0) > 0;
    var chips = problems.map(problemChip).join(' ');
    var actions = state.planBlocked ? '' :
      '<div class="meta-row" style="margin-top:9px">' +
        '<button type="button" class="btn tiny" data-assignment-action="edit" data-id="' + esc(a.id) + '">Edit</button>' +
        '<button type="button" class="btn tiny" data-assignment-action="refresh" data-id="' + esc(a.id) + '">Refresh stats</button>' +
        '<button type="button" class="btn tiny danger" data-assignment-action="delete" data-id="' + esc(a.id) + '">Delete</button>' +
      '</div>';
    return '<div class="assignment-item">' +
      '<div class="top">' +
        '<div><h4>' + esc(a.title) + '</h4>' +
          '<p>' + (a.classId ? 'Class: ' + esc(a.className || 'Class') : 'All institution students') +
            ' · Created ' + esc(shortDate(a.createdAt)) +
            (a.dueDate ? ' · Due ' + esc(String(a.dueDate).slice(0, 10)) : '') + '</p></div>' +
        '<div>' +
          '<span class="badge ' + (done ? 'success' : 'info') + '">' + esc(st.completedStudents || 0) + ' / ' + esc(st.totalStudents || 0) + ' completed</span> ' +
          '<span class="badge">avg ' + esc(st.averageSolved || 0) + ' / ' + esc(st.totalProblems || problems.length) + ' solved</span>' +
        '</div>' +
      '</div>' +
      (a.description ? '<p class="assignment-desc">' + esc(a.description) + '</p>' : '') +
      (chips ? '<div class="meta-row">' + chips + '</div>' : '') +
      '<div class="meta-row">' +
        progressBar(Number(st.completionRate || 0), 100, 140) +
        '<span class="small muted">' + esc(st.completionRate || 0) + '% of ' + esc(st.totalStudents || 0) + ' student(s) complete</span>' +
      '</div>' +
      actions +
      '</div>';
  }

  function renderAssignments() {
    var list = state.assignments || [];
    $('assignmentsList').innerHTML = list.map(assignmentCardHtml).join('');
    var empty = $('assignmentsEmpty');
    if (list.length) {
      empty.hidden = true;
    } else {
      empty.hidden = false;
      empty.innerHTML = '<strong>No assignments yet</strong>Create one above to assign practice problems to a class or the whole institution.';
    }
  }

  function resetAssignmentForm() {
    state.editingAssignmentId = null;
    $('assignmentFormTitle').textContent = 'Create an assignment';
    $('assignmentSubmitBtn').textContent = 'Create assignment';
    $('assignmentCancelBtn').hidden = true;
    $('assignmentTitle').value = '';
    $('assignmentDescription').value = '';
    $('assignmentProblems').value = '';
    $('assignmentDue').value = '';
    var sel = $('assignmentClass');
    sel.disabled = false;
    populateAssignmentClassSelect();
    setStatus('assignmentFormMsg', '');
  }

  async function startEditAssignment(id) {
    await switchTab('assignments', false);
    var a = (state.assignments || []).filter(function (x) { return x.id === id; })[0];
    if (!a) {
      await loadAssignments();
      a = (state.assignments || []).filter(function (x) { return x.id === id; })[0];
    }
    if (!a) {
      showGlobalAlert('That assignment was not found. Refresh the list and try again.', 'error');
      return;
    }
    if (state.planBlocked) {
      showGlobalAlert('Teacher tools are not enabled on this plan.', 'warn');
      return;
    }
    state.editingAssignmentId = a.id;
    $('assignmentFormTitle').textContent = 'Edit assignment';
    $('assignmentSubmitBtn').textContent = 'Save changes';
    $('assignmentCancelBtn').hidden = false;
    $('assignmentTitle').value = a.title || '';
    $('assignmentDescription').value = a.description || '';
    $('assignmentProblems').value = (a.problemIds || []).join(', ');
    $('assignmentDue').value = a.dueDate ? String(a.dueDate).slice(0, 10) : '';
    var sel = $('assignmentClass');
    sel.disabled = false;
    populateAssignmentClassSelect();
    var want = a.classId || '';
    var has = false;
    for (var i = 0; i < sel.options.length; i++) { if (sel.options[i].value === want) { has = true; break; } }
    if (!has && want) {
      var opt = document.createElement('option');
      opt.value = want;
      opt.textContent = a.className || 'Current class';
      sel.appendChild(opt);
    }
    sel.value = want;
    sel.disabled = true;
    $('assignmentClassHint').textContent = 'Class cannot be changed after creation. Delete and re-create the assignment to move it.';
    setStatus('assignmentFormMsg', '');
    if ($('assignmentFormCard').scrollIntoView) $('assignmentFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('assignmentTitle').focus();
  }

  async function submitAssignmentForm(ev) {
    ev.preventDefault();
    if (state.planBlocked) { setStatus('assignmentFormMsg', 'Teacher tools are not enabled on this plan.'); return; }
    var title = $('assignmentTitle').value.replace(/\s+/g, ' ').trim();
    if (title.length < 3) { setStatus('assignmentFormMsg', 'Title must be at least 3 characters.'); $('assignmentTitle').focus(); return; }
    var raw = $('assignmentProblems').value.trim();
    var ids = [];
    raw.split(/[\s,;]+/).forEach(function (part) {
      var id = part.trim();
      if (id && ids.indexOf(id) < 0) ids.push(id);
    });
    if (!ids.length) { setStatus('assignmentFormMsg', 'Enter at least one problem ID such as p001.'); $('assignmentProblems').focus(); return; }
    if (ids.length > 50) { setStatus('assignmentFormMsg', 'Up to 50 problem IDs per assignment.'); return; }
    var badId = ids.filter(function (id) { return !/^[a-zA-Z0-9_-]{1,40}$/.test(id); })[0];
    if (badId) { setStatus('assignmentFormMsg', 'Problem ID "' + badId + '" is not valid. Use IDs from the catalog like p001.'); return; }

    var editingId = state.editingAssignmentId;
    var classId = $('assignmentClass').value;
    if (!editingId && state.role === 'instructor' && !classId) {
      setStatus('assignmentFormMsg', 'Choose one of your classes for this assignment.');
      $('assignmentClass').focus();
      return;
    }
    var payload = {
      title: title,
      description: $('assignmentDescription').value.trim(),
      problemIds: ids,
      dueDate: $('assignmentDue').value || ''
    };
    if (!editingId) payload.classId = classId || '';
    var btn = $('assignmentSubmitBtn');
    btn.disabled = true;
    setStatus('assignmentFormMsg', editingId ? 'Saving...' : 'Creating...');
    try {
      if (editingId) {
        await api(withInstitution('/api/institution/assignments/' + encodeURIComponent(editingId)), { method: 'PATCH', body: payload });
        showGlobalAlert('Assignment updated.', 'success');
      } else {
        await api(withInstitution('/api/institution/assignments'), { method: 'POST', body: payload });
        showGlobalAlert('Assignment "' + title + '" created.', 'success');
      }
      resetAssignmentForm();
      await loadAssignments();
      if (state.activeClassId) await loadClassDetail(state.activeClassId, true);
      await refreshInstOverview(true);
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('assignmentFormMsg', (err && err.message) || 'Could not save the assignment.');
    }
    btn.disabled = false;
  }

  async function onAssignmentAction(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-assignment-action]') : null;
    if (!btn) return;
    var action = btn.getAttribute('data-assignment-action');
    var id = btn.getAttribute('data-id');
    if (action === 'edit') { await startEditAssignment(id); return; }
    var a = (state.assignments || []).filter(function (x) { return x.id === id; })[0] ||
      ((state.activeClass && state.activeClass.assignments) || []).filter(function (x) { return x.id === id; })[0];
    var title = a ? a.title : 'this assignment';
    if (action === 'refresh') {
      btn.disabled = true;
      try {
        await api(withInstitution('/api/institution/assignments/' + encodeURIComponent(id)), { method: 'POST', body: {} });
        showGlobalAlert('Stats refreshed for "' + title + '".', 'success');
        await loadAssignments();
        if (state.activeClassId) await loadClassDetail(state.activeClassId, true);
      } catch (err) {
        handleError(err, 'Could not refresh assignment stats.');
        btn.disabled = false;
      }
      return;
    }
    if (action === 'delete') {
      if (!window.confirm('Delete assignment "' + title + '"? Student progress is not affected.')) return;
      btn.disabled = true;
      try {
        await api(withInstitution('/api/institution/assignments/' + encodeURIComponent(id)), { method: 'DELETE' });
        if (state.editingAssignmentId === id) resetAssignmentForm();
        showGlobalAlert('Assignment "' + title + '" deleted.', 'success');
        await loadAssignments();
        if (state.activeClassId) await loadClassDetail(state.activeClassId, true);
        await refreshInstOverview(true);
      } catch (err) {
        handleError(err, 'Could not delete the assignment.');
        btn.disabled = false;
      }
    }
  }

  /* ---------------- members ---------------- */

  async function loadMembers() {
    var params = new URLSearchParams();
    var q = $('memberSearch').value.trim();
    var role = $('memberRoleFilter').value;
    if (q) params.set('q', q);
    if (role) params.set('role', role);
    var qs = params.toString();
    try {
      var data = await api(withInstitution('/api/institution/members' + (qs ? '?' + qs : '')));
      state.members = data.members || [];
      renderMembers();
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      state.members = [];
      $('membersBody').innerHTML = '';
      $('membersEmpty').hidden = false;
      $('membersEmpty').textContent = (err && err.message) || 'Could not load members.';
    }
  }

  function renderMembers() {
    var list = state.members || [];
    $('membersBody').innerHTML = list.map(function (m) {
      var last = m.lastActiveDay ? m.lastActiveDay : (m.lastLoginAt ? fmtDate(m.lastLoginAt) : '—');
      return '<tr>' +
        '<td><span class="cell-main">' + esc(m.displayName || m.username) + '</span>' +
          '<div class="cell-sub">@' + esc(m.username) + (m.email ? ' · ' + esc(m.email) : '') + '</div></td>' +
        '<td>' + roleBadge(m.role) + '</td>' +
        '<td>' + statusBadge(m.status) + '</td>' +
        '<td>' + esc(m.solvedCount || 0) + ' solved · ' + esc(m.xp || 0) + ' XP' +
          '<div class="cell-sub">' + esc(m.submissionCount || 0) + ' submission(s)' +
            (m.streak ? ' · ' + esc(m.streak) + ' day streak' : '') + '</div></td>' +
        '<td>' + esc(last) + '</td>' +
        '<td>' + esc(shortDate(m.createdAt)) + '</td>' +
        '</tr>';
    }).join('');
    var filtered = !!($('memberSearch').value.trim() || $('memberRoleFilter').value);
    var empty = $('membersEmpty');
    empty.hidden = list.length > 0;
    empty.textContent = filtered
      ? 'No members match these filters.'
      : 'No members in this institution yet. Invite people from the admin console.';
  }

  /* ---------------- staff events ---------------- */

  function bindStaffEvents() {
    if (state.staffEventsBound) return;
    state.staffEventsBound = true;

    var tabs = document.querySelectorAll('#consoleNav .console-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function (ev) {
        var tab = ev.currentTarget.getAttribute('data-tab');
        if (tab === state.activeTab) return;
        showGlobalAlert('');
        switchTab(tab, false);
      });
    }
    window.addEventListener('hashchange', function () {
      var tab = tabFromHash();
      if (tab !== state.activeTab) { showGlobalAlert(''); switchTab(tab, false); }
    });

    $('staffSignout').addEventListener('click', async function () {
      var btn = $('staffSignout');
      btn.disabled = true;
      try { await auth.logout(); } catch (_) { /* ignore */ }
      location.href = '/';
    });

    $('staffOpenClassesBtn').addEventListener('click', function () { switchTab('classes', false); });
    $('staffRecentClasses').addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-open-class]') : null;
      if (!btn) return;
      goToClass(btn.getAttribute('data-open-class'));
    });

    // Classes
    $('showClassFormBtn').addEventListener('click', function () {
      if (state.planBlocked) return;
      if (!$('classFormCard').hidden && !state.editingClassId) { closeClassForm(); return; }
      openClassForm(null);
    });
    $('classCancelBtn').addEventListener('click', closeClassForm);
    $('classForm').addEventListener('submit', submitClassForm);
    $('classesRefresh').addEventListener('click', function () { showGlobalAlert(''); loadClasses(); });
    $('classGrid').addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-open-class]') : null;
      if (!btn) return;
      openClass(btn.getAttribute('data-open-class'));
    });

    // Class detail
    $('copyJoinCodeBtn').addEventListener('click', async function () {
      var code = state.activeClass && state.activeClass.class ? state.activeClass.class.joinCode : $('classJoinCode').textContent;
      if (!code || code === '—') return;
      var ok = await copyText(code);
      setStatus('joinCodeMsg', ok ? 'Copied join code.' : 'Could not copy automatically — select the code and copy it.', ok);
    });
    $('classEditBtn').addEventListener('click', function () {
      if (state.activeClass && state.activeClass.class) openClassForm(state.activeClass.class);
    });
    $('classRegenBtn').addEventListener('click', regenerateJoinCode);
    $('classArchiveBtn').addEventListener('click', toggleClassArchive);
    $('classDeleteBtn').addEventListener('click', deleteActiveClass);
    $('classNewAssignmentBtn').addEventListener('click', async function () {
      if (state.planBlocked) return;
      var cls = state.activeClass && state.activeClass.class ? state.activeClass.class : null;
      await switchTab('assignments', false);
      resetAssignmentForm();
      if (cls) {
        var sel = $('assignmentClass');
        var has = false;
        for (var k = 0; k < sel.options.length; k++) { if (sel.options[k].value === cls.id) { has = true; break; } }
        if (has) sel.value = cls.id;
      }
      if ($('assignmentFormCard').scrollIntoView) $('assignmentFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('assignmentTitle').focus();
    });
    $('classAddForm').addEventListener('submit', submitAddMember);
    $('classRoster').addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-remove-student]') : null;
      if (!btn) return;
      var id = btn.getAttribute('data-remove-student');
      var name = btn.getAttribute('data-student-name') || 'this student';
      if (!window.confirm('Remove ' + name + ' from this class? Their account and progress stay intact.')) return;
      btn.disabled = true;
      removeClassStudent(id, name);
    });
    $('classAssignmentList').addEventListener('click', onAssignmentAction);

    // Assignments
    $('assignmentClass').addEventListener('change', function () {
      if (state.editingAssignmentId || state.role !== 'instructor') return;
      var v = $('assignmentClass').value;
      if (v) $('assignmentClassHint').textContent = 'Only students in the selected class see this assignment.';
      else $('assignmentClassHint').textContent = 'Pick one of your classes.';
    });
    $('assignmentForm').addEventListener('submit', submitAssignmentForm);
    $('assignmentCancelBtn').addEventListener('click', resetAssignmentForm);
    $('assignmentsRefresh').addEventListener('click', function () {
      showGlobalAlert('');
      loadAssignments();
      if (state.activeClassId) loadClassDetail(state.activeClassId, true);
    });
    $('assignmentsList').addEventListener('click', onAssignmentAction);

    // Members
    $('memberSearch').addEventListener('input', function () {
      clearTimeout(memberSearchTimer);
      memberSearchTimer = setTimeout(loadMembers, 250);
    });
    $('memberRoleFilter').addEventListener('change', loadMembers);
    $('membersRefresh').addEventListener('click', loadMembers);
  }

  /* ================= STUDENT PANEL ================= */

  async function initStudent() {
    $('instLoading').hidden = true;
    $('studentPanel').hidden = false;
    bindStudentEvents();
    await loadStudent();
  }

  async function loadStudent() {
    try {
      var data = await api('/api/student/overview');
      state.student = data;
      renderStudent();
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      var al = $('studentAlert');
      al.hidden = false;
      al.className = 'alert error';
      al.textContent = (err && err.message) || 'Could not load your student panel. Refresh the page to try again.';
    }
  }

  function renderStudent() {
    var data = state.student;
    if (!data) return;
    var u = data.user || state.user;
    var st = data.stats || {};
    var classes = data.classes || [];
    var assignments = data.assignments || [];
    var instName = (u.institution && u.institution.name) ? u.institution.name : '';

    $('studentSub').textContent = 'Signed in as @' + (u.username || '') +
      (instName ? ' · ' + instName : ' · not in an institution yet') +
      '. Join a class with a teacher\'s join code and track your assigned practice problems.';
    $('studentIdentity').innerHTML =
      '<a class="btn small" href="/profile">Profile &amp; sync</a>' +
      '<a class="btn small ghost" href="/practice">Browse problems</a>' +
      '<a class="btn small ghost" href="' + PLAYGROUND_URL + '" rel="noopener">Open compiler</a>';

    $('studentStats').innerHTML =
      statCard('Solved', st.solvedCount || 0, 'green', 'Synced solved problems') +
      statCard('XP', st.xp || 0, 'purple', 'From synced progress') +
      statCard('Day streak', st.streak || 0, 'amber', 'Keep it going') +
      statCard('Submissions', st.submissions || 0, '', 'Recorded in your account') +
      statCard('Classes', classes.length, '', 'Active classes');

    $('studentClasses').innerHTML = classes.map(function (c) {
      return '<article class="class-card">' +
        '<span style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start">' +
          '<span style="font-weight:600;font-size:15.5px">' + esc(c.name) + '</span>' +
          (c.subject ? '<span class="badge info">' + esc(c.subject) + '</span>' : '') +
        '</span>' +
        '<span class="class-meta" style="display:block">Teacher: ' + esc(c.teacherName || '—') + '</span>' +
        (c.description ? '<span class="class-meta" style="display:block">' + esc(c.description) + '</span>' : '') +
        '<span class="class-stats">' +
          '<span class="badge">' + esc(c.studentCount || 0) + ' student(s)</span>' +
          (c.createdAt ? '<span class="badge">Class started ' + esc(shortDate(c.createdAt)) + '</span>' : '') +
        '</span>' +
        '</article>';
    }).join('');
    $('studentClassesEmpty').hidden = classes.length > 0;

    $('studentAssignments').innerHTML = assignments.map(function (a) {
      var problems = a.problemIds || [];
      var total = Number(a.totalProblems || problems.length || 0);
      var solved = Number(a.solvedCount || 0);
      var pct = total ? Math.round((solved / total) * 100) : 0;
      var due = a.dueDate ? String(a.dueDate).slice(0, 10) : '';
      var chips = problems.map(problemChip).join(' ');
      var first = problems[0] || '';
      return '<article class="assignment-item student-assignment">' +
        '<div class="left">' +
          '<h4>' + esc(a.title) + '</h4>' +
          '<p>' + (a.className ? 'Class: ' + esc(a.className) : 'All institution students') +
            (due ? ' · Due ' + esc(due) : '') +
            (a.createdAt ? ' · Posted ' + esc(shortDate(a.createdAt)) : '') + '</p>' +
          (a.description ? '<p class="assignment-desc">' + esc(a.description) + '</p>' : '') +
          '<div class="meta-row">' +
            (a.completed ? '<span class="badge success">Completed</span>'
              : '<span class="badge info">' + esc(solved) + ' / ' + esc(total) + ' solved</span>') +
            (first ? '<a class="btn tiny primary" href="/problem?id=' + encodeURIComponent(first) + '">Open first problem</a>' : '') +
          '</div>' +
          (chips ? '<div class="meta-row">' + chips + '</div>' : '') +
        '</div>' +
        '<div class="right">' +
          progressBar(solved, total, 130) +
          '<span class="small muted">' + pct + '%</span>' +
        '</div>' +
        '</article>';
    }).join('');
    $('studentAssignmentsEmpty').hidden = assignments.length > 0;
  }

  async function submitStudentJoin(ev) {
    ev.preventDefault();
    var input = $('studentJoinCode');
    var code = input.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (!code) {
      setStatus('studentJoinMsg', 'Enter the join code your teacher shared.');
      input.focus();
      return;
    }
    var btn = $('studentJoinBtn');
    btn.disabled = true;
    setStatus('studentJoinMsg', 'Joining...');
    try {
      var data = await api('/api/student/join', { method: 'POST', body: { joinCode: code } });
      input.value = '';
      var clsName = data && data.class && data.class.name ? '"' + data.class.name + '"' : 'the class';
      setStatus('studentJoinMsg', 'Joined ' + clsName + '.', true);
      try { await auth.me(true); } catch (_) { /* ignore refresh */ }
      await loadStudent();
    } catch (err) {
      if (err && err.status === 401) { goLogin(); return; }
      setStatus('studentJoinMsg', (err && err.message) || 'Could not join the class.');
    }
    btn.disabled = false;
  }

  function bindStudentEvents() {
    if (state.studentEventsBound) return;
    state.studentEventsBound = true;
    $('studentJoinForm').addEventListener('submit', submitStudentJoin);
    $('studentJoinCode').addEventListener('input', function (ev) {
      var el = ev.currentTarget;
      el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
