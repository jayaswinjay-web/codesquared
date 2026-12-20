/* Enterprise management console for batches, awards and certificates.
 * All write actions use D1-backed APIs with CSRF and staff role checks. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };
  var state = { user: null, activeBatchId: null, batches: [], definitions: [], awards: [], certificates: [] };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function categoryLabel(c) {
    return ({ medal: 'Medal', honour: 'Honor', award: 'Award' })[c] || c || 'Award';
  }

  function fmt(value) {
    if (!value) return '-';
    var s = String(value).replace(' ', 'T');
    if (s.length === 19) s += 'Z';
    var d = new Date(s);
    return isNaN(d.getTime()) ? String(value).slice(0, 10) : d.toLocaleDateString();
  }

  function withInst(path) {
    var id = ($('staffInstId') && $('staffInstId').value || '').trim();
    if (!id) return path;
    return path + (path.indexOf('?') >= 0 ? '&' : '?') + 'institutionId=' + encodeURIComponent(id);
  }

  function api(path, opts) {
    return auth.api(withInst(path), opts);
  }

  function setStatus(id, text, ok) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function showAlert(text, kind) {
    var el = $('mgmtAlert');
    if (!el) return;
    el.hidden = !text;
    el.className = 'alert ' + (kind || 'info');
    el.textContent = text || '';
  }

  function denied(title, text) {
    $('mgmtLoading').hidden = true;
    $('mgmtApp').hidden = true;
    $('mgmtDenied').hidden = false;
    $('deniedTitle').textContent = title;
    $('deniedText').textContent = text;
  }

  function activeTab() {
    var el = document.querySelector('.mgmt-tab.active');
    return el ? el.getAttribute('data-mgmt-tab') : 'batches';
  }

  function bindTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('.mgmt-tab'), function (btn) {
      btn.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.mgmt-tab'), function (b) {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-selected', String(b === btn));
        });
        Array.prototype.forEach.call(document.querySelectorAll('.mgmt-section'), function (s) {
          s.classList.toggle('active', s.id === 'mgmt-' + btn.getAttribute('data-mgmt-tab'));
        });
      });
    });
  }

  function loadInstitutions() {
    if (!state.user || state.user.role !== 'superadmin') return Promise.resolve(true);
    return api('/api/institution/overview').then(function (data) {
      if (!data.selectInstitution) {
        $('staffInstId').value = data.institution && data.institution.id || '';
        return !!$('staffInstId').value;
      }
      var list = data.institutions || [];
      $('instPickerCard').hidden = false;
      $('staffInstSelect').innerHTML = list.length
        ? list.map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.name) + ' (' + esc(i.plan) + ')</option>'; }).join('')
        : '<option value="">No institutions yet</option>';
      $('staffInstId').value = list.length ? list[0].id : '';
      $('staffInstSelect').addEventListener('change', function () {
        $('staffInstId').value = this.value;
        reloadAll();
      });
      return !!$('staffInstId').value;
    }).catch(function () { return false; });
  }

  function loadClasses() {
    return api('/api/teacher/classes').then(function (data) {
      var classes = data.classes || [];
      var options = '<option value="">Institution-wide (admin only)</option>' + classes.map(function (c) {
        return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (' + esc(c.joinCode) + ')</option>';
      }).join('');
      $('batchClass').innerHTML = options;
    }).catch(function () {});
  }

  function loadBatches() {
    return api('/api/batches').then(function (data) {
      state.batches = data.batches || [];
      var term = ($('batchSearch').value || '').trim().toLowerCase();
      var list = state.batches.filter(function (b) {
        return !term || (b.name + ' ' + b.code + ' ' + (b.className || '')).toLowerCase().indexOf(term) >= 0;
      });
      $('batchList').innerHTML = list.length ? list.map(function (b) {
        return '<div class="row-card"><div><h3>' + esc(b.name) + '</h3>' +
          '<div class="small">Code <span class="code-chip">' + esc(b.code) + '</span> &#183; ' + esc(b.memberCount) + ' members &#183; ' +
          esc(b.awardCount) + ' awards &#183; ' + esc(b.certificateCount) + ' certificates' +
          (b.className ? ' &#183; ' + esc(b.className) : '') + '</div>' +
          '<div class="small">' + esc(fmt(b.startDate)) + ' to ' + esc(fmt(b.endDate)) + ' &#183; ' + esc(b.status) + '</div></div>' +
          '<div class="btn-row"><button type="button" class="btn small" data-members="' + esc(b.id) + '">Members</button>' +
          '<button type="button" class="btn small ghost" data-del-batch="' + esc(b.id) + '">Delete</button></div></div>';
      }).join('') : '<p class="small muted">No batches yet. Create one to group learners for awards and certificates.</p>';
      fillBatchSelects();
    }).catch(function (err) { showAlert((err && err.message) || 'Batches could not be loaded.', 'error'); });
  }

  function fillBatchSelects() {
    ['issueBatch', 'certIssueBatch'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.innerHTML = '<option value="">Institution-wide selection</option>' + state.batches.map(function (b) {
        return '<option value="' + esc(b.id) + '">' + esc(b.name) + ' (' + esc(b.code) + ')</option>';
      }).join('');
    });
  }

  function openMembers(batchId) {
    state.activeBatchId = batchId;
    var batch = state.batches.filter(function (b) { return b.id === batchId; })[0];
    $('memberCard').hidden = false;
    $('memberTitle').textContent = 'Members - ' + (batch ? batch.name : 'batch');
    $('memberInput').value = '';
    setStatus('memberMsg', '');
    return loadMembers();
  }

  function loadMembers() {
    if (!state.activeBatchId) return Promise.resolve();
    return api('/api/batches/' + encodeURIComponent(state.activeBatchId) + '/members').then(function (data) {
      var members = data.members || [];
      $('memberList').innerHTML = members.length ? members.map(function (m) {
        return '<div class="row-card"><div><h3>' + esc(m.displayName) + '</h3>' +
          '<div class="small">@' + esc(m.username) + ' &#183; ' + esc(m.solvedCount) + ' solved &#183; ' + esc(m.xp) + ' XP &#183; ' + esc(m.streak) + '-day streak</div></div>' +
          '<button type="button" class="btn small ghost" data-del-member="' + esc(m.id) + '">Remove</button></div>';
      }).join('') : '<p class="small muted">No members yet. Add learners by username or email.</p>';
    }).catch(function (err) { setStatus('memberMsg', (err && err.message) || 'Could not load members.', false); });
  }

  function isAdmin() {
    return !!state.user && (state.user.role === 'superadmin' || state.user.role === 'org_admin');
  }

  function applyRoleVisibility() {
    var admin = isAdmin();
    var certTab = document.querySelector('.mgmt-tab[data-mgmt-tab="certificates"]');
    var certSection = $('mgmt-certificates');
    if (certTab) certTab.hidden = !admin;
    if (certSection) certSection.hidden = !admin;
    if (!admin) {
      var defForm = $('defForm');
      var defCard = defForm && defForm.closest ? defForm.closest('section') : null;
      if (defCard) defCard.hidden = true;
    }
  }

  function loadDefsAndAwards() {
    return api('/api/admin/awards').then(function (data) {
      state.definitions = data.definitions || [];
      state.awards = data.awards || [];
      $('issueDef').innerHTML = state.definitions.map(function (d) {
        return '<option value="' + esc(d.id) + '">' + esc(d.name) + ' (' + esc(d.tier) + ' ' + esc(categoryLabel(d.category)) + ')</option>';
      }).join('') || '<option value="">Create a definition first</option>';
      $('awardDefList').innerHTML = state.definitions.length ? state.definitions.map(function (d) {
        var c = d.criteria || {};
        var rules = [];
        if (c.solvedMin) rules.push(c.solvedMin + ' solved');
        if (c.xpMin) rules.push(c.xpMin + ' XP');
        if (c.streakMin) rules.push(c.streakMin + ' day streak');
        if (!rules.length) rules.push('manual issue');
        return '<div class="row-card"><div><h3>' + esc(d.name) + ' <span class="badge">' + esc(d.tier) + '</span></h3>' +
          '<div class="small">' + esc(d.code) + ' &#183; ' + esc(categoryLabel(d.category)) + ' &#183; ' + esc(rules.join(', ')) +
          ' &#183; ' + esc(d.issuedCount) + ' issued &#183; ' + esc(d.status) + '</div>' +
          (d.description ? '<p class="small">' + esc(d.description) + '</p>' : '') + '</div></div>';
      }).join('') : '<p class="small muted">No award definitions yet.</p>';
      var canRevoke = isAdmin();
      $('issuedAwardList').innerHTML = state.awards.length ? state.awards.map(function (a) {
        return '<div class="row-card"><div><h3>' + esc(a.name || a.code) + '</h3>' +
          '<div class="small">' + esc(a.displayName) + ' &#183; ' + esc(a.tier) + ' &#183; ' + esc(fmt(a.issuedAt)) +
          (a.batchName ? ' &#183; ' + esc(a.batchName) : '') + ' &#183; ' + esc(a.status) + '</div></div>' +
          (canRevoke && a.status === 'active' ? '<button type="button" class="btn small ghost" data-revoke-award="' + esc(a.id) + '">Revoke</button>' : '') + '</div>';
      }).join('') : '<p class="small muted">No awards have been issued.</p>';
    }).catch(function (err) { showAlert((err && err.message) || 'Awards could not be loaded.', 'error'); });
  }

  function loadAwards() {
    return loadDefsAndAwards();
  }

  function loadCertificates() {
    if (!isAdmin()) return Promise.resolve();
    return api('/api/admin/certificates').then(function (data) {
      state.certificates = data.certificates || [];
      var term = ($('certSearch').value || '').trim().toLowerCase();
      var list = state.certificates.filter(function (c) {
        return !term || (c.displayName + ' ' + c.verificationCode + ' ' + c.title).toLowerCase().indexOf(term) >= 0;
      });
      $('certIssueList').innerHTML = list.length ? list.map(function (c) {
        return '<div class="row-card"><div><h3>' + esc(c.title) + '</h3>' +
          '<div class="small">' + esc(c.displayName) + ' &#183; ' + esc(c.institutionName || 'CODE SQUARED') +
          (c.batchName ? ' &#183; ' + esc(c.batchName) : '') + ' &#183; ' + esc(fmt(c.issuedAt)) + '</div>' +
          '<div class="small code-chip" style="margin-top:4px">' + esc(c.verificationCode) + '</div></div>' +
          (c.status === 'active' ? '<button type="button" class="btn small ghost" data-revoke-cert="' + esc(c.id) + '">Revoke</button>' : '<span class="badge">revoked</span>') + '</div>';
      }).join('') : '<p class="small muted">No certificates have been issued.</p>';
    }).catch(function (err) { showAlert((err && err.message) || 'Certificates could not be loaded.', 'error'); });
  }

  function reloadAll() {
    loadClasses();
    loadBatches();
    loadAwards();
    loadCertificates();
  }

  function bindForms() {
    $('batchForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      setStatus('batchMsg', 'Creating...', false);
      api('/api/batches', {
        method: 'POST',
        body: {
          name: $('batchName').value, code: $('batchCode').value, description: $('batchDesc').value,
          classId: $('batchClass').value, status: $('batchStatus').value,
          startDate: $('batchStart').value, endDate: $('batchEnd').value
        }
      }).then(function (data) {
        setStatus('batchMsg', 'Created ' + data.batch.code + '.', true);
        $('batchForm').reset();
        loadBatches();
      }).catch(function (err) { setStatus('batchMsg', (err && err.message) || 'Could not create batch.', false); });
    });

    $('batchSearch').addEventListener('input', loadBatches);
    $('batchRefresh').addEventListener('click', loadBatches);
    $('memberClose').addEventListener('click', function () { $('memberCard').hidden = true; state.activeBatchId = null; });
    $('memberForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var value = $('memberInput').value.trim();
      if (!value) { setStatus('memberMsg', 'Enter a username or email.', false); return; }
      setStatus('memberMsg', 'Adding...', false);
      api('/api/batches/' + encodeURIComponent(state.activeBatchId) + '/members', { method: 'POST', body: { users: value } })
        .then(function (data) {
          setStatus('memberMsg', 'Added ' + data.added + ' learner(s).', true);
          $('memberInput').value = '';
          loadMembers();
          loadBatches();
        }).catch(function (err) { setStatus('memberMsg', (err && err.message) || 'Could not add member.', false); });
    });

    $('defForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      setStatus('defMsg', 'Creating...', false);
      api('/api/admin/awards', {
        method: 'POST',
        body: {
          name: $('defName').value, code: $('defCode').value, category: $('defCategory').value,
          tier: $('defTier').value, description: $('defDesc').value,
          criteria: { solvedMin: Number($('defSolved').value || 0), xpMin: Number($('defXp').value || 0), streakMin: Number($('defStreak').value || 0) }
        }
      }).then(function () {
        setStatus('defMsg', 'Award definition created.', true);
        $('defForm').reset();
        loadAwards();
      }).catch(function (err) { setStatus('defMsg', (err && err.message) || 'Could not create award.', false); });
    });

    $('issueForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      setStatus('issueMsg', 'Issuing...', false);
      api('/api/admin/awards/issue', {
        method: 'POST',
        body: {
          definitionId: $('issueDef').value, batchId: $('issueBatch').value,
          users: $('issueUsers').value, note: $('issueNote').value,
          override: $('issueOverride').checked
        }
      }).then(function (data) {
        setStatus('issueMsg', 'Issued ' + data.issuedCount + ' award(s); skipped ' + (data.skipped || []).length + '.', true);
        $('issueNote').value = '';
        $('issueOverride').checked = false;
        loadAwards();
      }).catch(function (err) { setStatus('issueMsg', (err && err.message) || 'Could not issue award.', false); });
    });

    $('awardRefresh').addEventListener('click', loadAwards);
    $('certRefresh').addEventListener('click', loadCertificates);
    $('certSearch').addEventListener('input', loadCertificates);

    $('certIssueForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      setStatus('certIssueMsg', 'Issuing...', false);
      api('/api/admin/certificates', {
        method: 'POST',
        body: {
          title: $('certIssueTitle').value, trackId: $('certIssueTrack').value, batchId: $('certIssueBatch').value,
          users: $('certIssueUsers').value, note: $('certIssueNote').value
        }
      }).then(function (data) {
        setStatus('certIssueMsg', 'Issued ' + data.issuedCount + ' certificate(s).', true);
        loadCertificates();
      }).catch(function (err) { setStatus('certIssueMsg', (err && err.message) || 'Could not issue certificates.', false); });
    });

    document.addEventListener('click', function (ev) {
      var target = ev.target;
      var members = target.getAttribute && target.getAttribute('data-members');
      if (members) { openMembers(members); return; }
      var delBatch = target.getAttribute && target.getAttribute('data-del-batch');
      if (delBatch && window.confirm('Delete this batch? Issued awards and certificates will be kept.')) {
        api('/api/batches/' + encodeURIComponent(delBatch), { method: 'DELETE' })
          .then(function () { $('memberCard').hidden = true; loadBatches(); })
          .catch(function (err) { showAlert((err && err.message) || 'Could not delete batch.', 'error'); });
        return;
      }
      var delMember = target.getAttribute && target.getAttribute('data-del-member');
      if (delMember && window.confirm('Remove this learner from the batch?')) {
        api('/api/batches/' + encodeURIComponent(state.activeBatchId) + '/members?userId=' + encodeURIComponent(delMember), { method: 'DELETE' })
          .then(function () { loadMembers(); loadBatches(); })
          .catch(function (err) { setStatus('memberMsg', (err && err.message) || 'Could not remove member.', false); });
        return;
      }
      var revokeAward = target.getAttribute && target.getAttribute('data-revoke-award');
      if (revokeAward) {
        var reason = window.prompt('Reason for revoking this award:');
        if (reason === null) return;
        api('/api/admin/awards/issued/' + encodeURIComponent(revokeAward), { method: 'PATCH', body: { status: 'revoked', note: reason } })
          .then(loadAwards).catch(function (err) { showAlert((err && err.message) || 'Could not revoke award.', 'error'); });
        return;
      }
      var revokeCert = target.getAttribute && target.getAttribute('data-revoke-cert');
      if (revokeCert) {
        var certReason = window.prompt('Reason for revoking this certificate:');
        if (certReason === null) return;
        api('/api/admin/certificates/' + encodeURIComponent(revokeCert), { method: 'PATCH', body: { status: 'revoked', note: certReason } })
          .then(loadCertificates).catch(function (err) { showAlert((err && err.message) || 'Could not revoke certificate.', 'error'); });
      }
    });
  }

  function boot() {
    if (!auth) { denied('Sign in required', 'Account services are unavailable. Sign in to use enterprise tools.'); return; }
    auth.me(true).then(function (res) {
      var user = res && res.user;
      if (!user) { denied('Sign in required', 'Sign in with a teacher or administrator account.'); return; }
      if (!['superadmin', 'org_admin', 'instructor'].includes(user.role)) { denied('Staff access required', 'Your account can learn and practice, but it cannot manage batches or issue awards.'); return; }
      state.user = user;
      applyRoleVisibility();
      $('mgmtLoading').hidden = true;
      $('mgmtApp').hidden = false;
      bindTabs();
      bindForms();
      return loadInstitutions().then(function (ok) {
        if (!ok && user.role === 'superadmin') showAlert('Create an institution in the admin console before managing batches.', 'info');
        return Promise.all([loadClasses(), loadBatches(), loadAwards(), loadCertificates()]);
      });
    }).catch(function () { denied('Could not check access', 'Sign in again and retry.'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
