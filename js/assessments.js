/* Assessments page: learners take timed assessments; staff create assessments
 * and review results plus similarity-based integrity checks. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };
  var state = {
    user: null, assessments: [], managed: [], previewProblems: [],
    active: null, activeAssessment: null,
    staffDetail: null, timer: null
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function showFlash(text, kind) {
    var el = $('flash');
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.className = 'alert ' + (kind === 'success' ? 'success' : kind === 'info' ? 'info' : kind === 'warn' ? 'warn' : 'error');
    el.textContent = text;
  }
  function parseSqlUtc(v) { return new Date(String(v || '').replace(' ', 'T') + 'Z'); }
  function fmtWhen(v) {
    if (!v) return '—';
    var d = parseSqlUtc(v);
    return isNaN(d.getTime()) ? String(v) : d.toLocaleString();
  }
  function fmtRemaining(ms) {
    if (ms <= 0) return 'ended';
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60); s -= m * 60;
    return String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
  }
  function optLabel(p) {
    return '<span><strong>' + esc(p.title) + '</strong> <span class="small muted">' + esc(p.id) + ' · ' + esc(p.difficulty) + (p.topics && p.topics.length ? ' · ' + esc(p.topics.join(', ')) : '') + '</span></span>';
  }

  function loadAll() {
    return auth.api('/api/assessments').then(function (data) {
      state.assessments = Array.isArray(data.assessments) ? data.assessments : [];
      state.managed = Array.isArray(data.managed) ? data.managed : [];
      renderAssessments();
      renderManaged();
    });
  }

  function renderAssessments() {
    var el = $('assessmentList');
    if (!el) return;
    if (!state.assessments.length) {
      var isStaff = state.user && ['superadmin', 'org_admin', 'instructor'].indexOf(state.user.role) >= 0;
      el.innerHTML = '<p class="small muted" style="margin:0">No assessments are available for your account yet.' +
        (isStaff ? ' Use the form below to create one.' : ' Check back later or ask your instructor.') + '</p>';
      return;
    }
    el.innerHTML = state.assessments.map(function (a) {
      var attempt = a.myAttempt;
      var status = '';
      if (attempt) {
        if (attempt.active) {
          status = '<p class="small muted" style="margin:0">In progress · live score ' + esc(attempt.score) + ' / ' + esc(attempt.maxScore) + ' · ends ' + esc(fmtWhen(attempt.endsAt)) + '</p>';
        } else {
          status = '<p class="small muted" style="margin:0">' + (attempt.passed ? '<span class="pill easy">Passed</span>' : '<span class="pill">Not passed</span>') +
            ' · ' + esc(attempt.score) + ' / ' + esc(attempt.maxScore) + ' points</p>';
        }
      }
      var button = !attempt
        ? '<button class="btn primary small" type="button" data-action="start" data-id="' + esc(a.id) + '">Start assessment</button>'
        : (attempt.active
          ? '<button class="btn primary small" type="button" data-action="resume" data-id="' + esc(a.id) + '">Resume attempt</button>'
          : '<button class="btn small" type="button" data-action="view" data-id="' + esc(a.id) + '">View details</button>');
      return '<article class="card assessment-card" data-assessment-id="' + esc(a.id) + '">' +
        '<h3 style="margin:0;font-size:18px">' + esc(a.title) + '</h3>' +
        '<p class="small muted" style="margin:0;line-height:1.7">' + esc(a.description || 'Timed coding assessment.') + '</p>' +
        '<div class="assessment-meta"><span class="pill">' + esc(a.problemCount) + ' problems</span><span class="pill">' + esc(a.durationMinutes) + ' min</span><span class="pill">Pass at ' + esc(a.passScore) + ' pts</span>' +
        (a.institutionId ? '<span class="pill">Institution</span>' : '<span class="pill">Open to all learners</span>') + '</div>' +
        status + '<div class="btn-row" style="margin:0">' + button + '</div></article>';
    }).join('');
    Array.prototype.forEach.call(el.querySelectorAll('button[data-action]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var action = btn.getAttribute('data-action');
        if (action === 'start') startAttempt(id);
        else if (action === 'resume') openAttempt(id);
        else openAttempt(id);
      });
    });
  }

  function showAttempt(assessment, attempt) {
    state.active = attempt;
    state.activeAssessment = assessment;
    var panel = $('attemptPanel');
    if (!panel) return;
    panel.hidden = false;
    $('attemptTitle').textContent = assessment.title;
    var statusEl = $('attemptStatus');
    var body = $('attemptBody');
    var meta = $('attemptMeta');
    if (!attempt) { body.innerHTML = ''; return; }
    var ends = parseSqlUtc(attempt.endsAt);
    var problems = (assessment.problems || []).map(function (p) {
      return '<li style="margin-bottom:8px"><a class="link" href="/practice/' + esc(p.id) + '" target="_blank" rel="noopener">' + esc(p.title) + '</a> ' +
        '<span class="pill ' + esc(String(p.difficulty).toLowerCase()) + '">' + esc(p.difficulty) + '</span> <span class="pill">' + esc(p.points) + ' pts</span></li>';
    }).join('');
    if (attempt.active) {
      statusEl.textContent = 'In progress';
      statusEl.className = 'pill';
      meta.innerHTML = 'Time left: <strong id="acTimer">' + esc(fmtRemaining(ends.getTime() - Date.now())) + '</strong> · Ends ' + esc(fmtWhen(attempt.endsAt)) + ' · Pass score ' + esc(assessment.passScore) + ' / ' + esc(attempt.maxScore);
      body.innerHTML = '<p class="attempt-score" style="margin:0 0 8px">Live score: ' + esc(attempt.score) + ' / ' + esc(attempt.maxScore) + '</p>' +
        '<p class="small muted" style="margin:0 0 10px">Solved ' + esc(attempt.solvedCount) + ' of ' + esc((assessment.problems || []).length) + '. Open a problem in a new tab, submit your solution for verification, then return here and refresh your score. Only accepted submissions made before the attempt ends count.</p>' +
        '<ul style="margin:0 0 12px;padding-left:18px">' + problems + '</ul>' +
        '<div class="btn-row" style="margin:0"><button class="btn" id="acRefresh" type="button">Refresh score</button><button class="btn ghost" id="acFinish" type="button">Finish assessment</button><span id="acMsg" class="status" role="status" aria-live="polite"></span></div>';
      $('acRefresh').addEventListener('click', function () { openAttempt(assessment.id, true); });
      $('acFinish').addEventListener('click', function () {
        if (!window.confirm('Finish this assessment now? Your score is final and you cannot restart it.')) return;
        finishAttempt(assessment.id);
      });
      startTimer();
    } else {
      statusEl.textContent = attempt.passed ? 'Passed' : 'Not passed';
      statusEl.className = 'pill' + (attempt.passed ? ' easy' : '');
      meta.innerHTML = 'Finished ' + esc(fmtWhen(attempt.finishedAt)) + ' · Pass score ' + esc(assessment.passScore) + ' / ' + esc(attempt.maxScore);
      body.innerHTML = '<p class="attempt-score" style="margin:0 0 8px">' + esc(attempt.score) + ' / ' + esc(attempt.maxScore) + ' points · solved ' + esc(attempt.solvedCount) + '</p>' +
        '<ul style="margin:0 0 12px;padding-left:18px">' + problems + '</ul>' +
        '<div class="btn-row" style="margin:0"><a class="btn primary" href="/practice">Keep practicing</a></div>';
      stopTimer();
    }
  }

  function stopTimer() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }
  function startTimer() {
    stopTimer();
    state.timer = setInterval(function () {
      var el = $('acTimer');
      if (!el || !state.active || !state.active.active) { stopTimer(); return; }
      var ends = parseSqlUtc(state.active.endsAt);
      var remaining = ends.getTime() - Date.now();
      el.textContent = fmtRemaining(remaining);
      if (remaining <= 0) {
        stopTimer();
        var id = state.activeAssessment && state.activeAssessment.id;
        if (id) finishAttempt(id, true);
      }
    }, 1000);
  }

  function openAttempt(id, silent) {
    return auth.api('/api/assessments/' + encodeURIComponent(id)).then(function (data) {
      state.activeAssessment = data.assessment;
      if (data.myAttempt) showAttempt(data.assessment, data.myAttempt);
      else { $('attemptPanel').hidden = true; }
      if (!silent) showFlash('', 'info');
    }).catch(function (err) { showFlash((err && err.message) || 'Could not load the assessment.', 'error'); });
  }

  function startAttempt(id) {
    auth.api('/api/assessments/' + encodeURIComponent(id) + '/start', { method: 'POST', body: {} })
      .then(function (data) {
        showFlash('', 'info');
        state.activeAssessment = data.assessment;
        showAttempt(data.assessment, data.attempt);
        loadAll();
        var panel = $('attemptPanel');
        if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function (err) { showFlash((err && err.message) || 'Could not start the assessment.', 'error'); });
  }

  function finishAttempt(id, auto) {
    return auth.api('/api/assessments/' + encodeURIComponent(id) + '/finish', { method: 'POST', body: {} })
      .then(function (data) {
        state.activeAssessment = data.assessment;
        showAttempt(data.assessment, data.attempt);
        loadAll();
        if (!auto) showFlash('Assessment finished and score recorded.', 'success');
      })
      .catch(function (err) { showFlash((err && err.message) || 'Could not finish the assessment.', 'error'); });
  }

  /* ---------------- staff ---------------- */
  function renderManaged() {
    var staffSection = $('staffSection');
    if (!staffSection) return;
    var isStaff = state.user && ['superadmin', 'org_admin', 'instructor'].indexOf(state.user.role) >= 0;
    staffSection.hidden = !isStaff;
    if (!isStaff) return;
    var el = $('managedList');
    if (!el) return;
    if (!state.managed.length) {
      el.innerHTML = '<p class="small muted" style="margin:0">No assessments created yet. Use the form above to create one.</p>';
      return;
    }
    el.innerHTML = state.managed.map(function (a) {
      return '<div class="staff-row" data-managed-id="' + esc(a.id) + '">' +
        '<div><strong>' + esc(a.title) + '</strong> <span class="badge ' + (a.status === 'active' ? 'success' : '') + '">' + esc(a.status) + '</span>' +
        '<div class="small muted" style="margin-top:4px">' + esc(a.institutionId ? 'Institution assessment' : 'Open to all learners') + ' · ' + esc(a.problemCount) + ' problems · ' + esc(a.durationMinutes) + ' min · ' +
        esc(a.attemptCount) + ' attempt' + (a.attemptCount === 1 ? '' : 's') + ' (' + esc(a.finishedCount) + ' finished)</div></div>' +
        '<div class="btn-row" style="margin:0"><button class="btn small" type="button" data-staff-action="results" data-id="' + esc(a.id) + '">View results</button>' +
        '<button class="btn small ghost" type="button" data-staff-action="integrity" data-id="' + esc(a.id) + '">Integrity check</button>' +
        (a.status === 'active' ? '<button class="btn small ghost" type="button" data-staff-action="archive" data-id="' + esc(a.id) + '">Archive</button>' : '') +
        '</div></div>';
    }).join('');
    Array.prototype.forEach.call(el.querySelectorAll('button[data-staff-action]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var action = btn.getAttribute('data-staff-action');
        if (action === 'results') loadStaffResults(id);
        else if (action === 'integrity') loadIntegrity(id);
        else if (action === 'archive') archiveAssessment(id);
      });
    });
  }

  function showStaffDetail(title, html) {
    var panel = $('staffDetail');
    if (!panel) return;
    panel.hidden = false;
    $('staffDetailTitle').textContent = title;
    $('staffDetailBody').innerHTML = html;
    if (panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function loadStaffResults(id) {
    auth.api('/api/assessments/' + encodeURIComponent(id)).then(function (data) {
      var a = data.assessment;
      var attempts = data.attempts || [];
      var rows = attempts.map(function (t) {
        return '<tr><td>' + esc(t.displayName) + ' <span class="small muted">@' + esc(t.username) + '</span></td>' +
          '<td>' + esc(t.score) + ' / ' + esc(t.maxScore) + '</td>' +
          '<td>' + (t.finishedAt ? (t.passed ? '<span class="pill easy">Passed</span>' : '<span class="pill">Not passed</span>') : '<span class="pill">In progress</span>') + '</td>' +
          '<td class="muted">' + esc(fmtWhen(t.startedAt)) + '</td><td class="muted">' + esc(t.finishedAt ? fmtWhen(t.finishedAt) : '—') + '</td></tr>';
      }).join('');
      var html = '<p class="small muted" style="margin:0 0 10px">' + esc(a.title) + ' · pass score ' + esc(a.passScore) + ' / ' + esc(a.maxScore) + '</p>' +
        (attempts.length
          ? '<div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Score</th><th>Status</th><th>Started</th><th>Finished</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<p class="small muted" style="margin:0">No attempts yet.</p>');
      showStaffDetail('Results: ' + a.title, html);
    }).catch(function (err) { showFlash((err && err.message) || 'Could not load results.', 'error'); });
  }

  function loadIntegrity(id) {
    auth.api('/api/assessments/' + encodeURIComponent(id) + '/integrity').then(function (data) {
      var pairs = data.pairs || [];
      var html = '<p class="small muted" style="margin:0 0 10px">Checked ' + esc(data.attemptsChecked) + ' attempt' + (data.attemptsChecked === 1 ? '' : 's') + ' and ' + esc(data.submissionsChecked) + ' accepted submission' + (data.submissionsChecked === 1 ? '' : 's') + '. ' + esc(data.note || '') + '</p>';
      if (!pairs.length) {
        html += '<p class="small muted" style="margin:0">No high-similarity pairs were detected with the current threshold.</p>';
      } else {
        html += '<div class="table-wrap"><table><thead><tr><th>Problem</th><th>Learners</th><th>Similarity</th></tr></thead><tbody>' +
          pairs.map(function (p) {
            return '<tr><td>' + esc(p.problemId) + '</td><td>@' + esc(p.a.username) + ' ↔ @' + esc(p.b.username) + '</td><td>' + Math.round(p.similarity * 100) + '%</td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      showStaffDetail('Integrity check', html);
    }).catch(function (err) { showFlash((err && err.message) || 'Could not run the integrity check.', 'error'); });
  }

  function archiveAssessment(id) {
    if (!window.confirm('Archive this assessment? Learners will no longer see it as available.')) return;
    auth.api('/api/assessments/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
      showFlash('Assessment archived.', 'success');
      loadAll();
    }).catch(function (err) { showFlash((err && err.message) || 'Could not archive the assessment.', 'error'); });
  }

  function renderProblemPicker(filter) {
    var box = $('asProblems');
    if (!box) return;
    var q = String(filter || '').toLowerCase().trim();
    var list = state.previewProblems.filter(function (p) {
      if (!q) return true;
      return (p.id + ' ' + p.title + ' ' + p.difficulty + ' ' + (p.topics || []).join(' ')).toLowerCase().indexOf(q) !== -1;
    });
    if (!list.length) { box.innerHTML = '<p class="small muted" style="margin:0">No problems match that filter.</p>'; return; }
    box.innerHTML = list.map(function (p) {
      return '<label class="problem-pick"><input type="checkbox" name="asProblem" value="' + esc(p.id) + '" data-problem-id="' + esc(p.id) + '">' + optLabel(p) + '</label>';
    }).join('');
    updateSelectedSummary();
  }
  function selectedProblemIds() {
    return Array.prototype.slice.call(document.querySelectorAll('#asProblems input[name="asProblem"]:checked')).map(function (el) { return el.value; });
  }
  function updateSelectedSummary() {
    var el = $('asSelectedSummary');
    if (!el) return;
    var ids = selectedProblemIds();
    el.textContent = ids.length + ' problem' + (ids.length === 1 ? '' : 's') + ' selected.';
  }

  function initStaffForm() {
    var form = $('assessmentForm');
    if (!form) return;
    auth.api('/api/preview/problems').then(function (data) {
      state.previewProblems = Array.isArray(data) ? data : [];
      renderProblemPicker('');
    }).catch(function () { $('asProblems').innerHTML = '<p class="small muted" style="margin:0">Could not load the problem list.</p>'; });
    var search = $('asSearch');
    if (search) search.addEventListener('input', function () { renderProblemPicker(search.value); });
    var box = $('asProblems');
    if (box) box.addEventListener('change', function (ev) {
      if (ev.target && ev.target.name === 'asProblem') updateSelectedSummary();
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var title = $('asTitle').value.trim();
      var description = $('asDescription').value.trim();
      var duration = Number($('asDuration').value);
      var ids = selectedProblemIds();
      var status = $('asStatus');
      function set(text, ok) { if (!status) return; status.textContent = text || ''; status.className = 'status ' + (ok ? 'ok' : (text ? 'err' : '')); }
      if (title.length < 3) { set('Title must be at least 3 characters.', false); return; }
      if (!ids.length) { set('Select at least one problem.', false); return; }
      if (ids.length > 20) { set('Select at most 20 problems.', false); return; }
      if (!Number.isInteger(duration) || duration < 5 || duration > 180) { set('Duration must be a whole number between 5 and 180 minutes.', false); return; }
      var btn = $('asCreateBtn'); if (btn) btn.disabled = true;
      set('Creating…', true);
      auth.api('/api/assessments', { method: 'POST', body: { title: title, description: description, durationMinutes: duration, problemIds: ids } })
        .then(function (data) {
          set('Assessment created.', true);
          showFlash('Assessment created: ' + (data.assessment && data.assessment.title ? data.assessment.title : title), 'success');
          form.reset();
          $('asDuration').value = '45';
          updateSelectedSummary();
          return loadAll();
        })
        .catch(function (err) { set((err && err.message) || 'Could not create the assessment.', false); })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }

  function init() {
    if (!auth) return;
    auth.me(true).then(function (res) {
      if (!res || !res.user) { location.href = '/login?next=' + encodeURIComponent('/assessments'); return; }
      state.user = res.user;
      initStaffForm();
      return loadAll();
    }).catch(function () {
      $('assessmentList').innerHTML = '<p class="small muted" style="margin:0">Could not load assessments right now. Please refresh.</p>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
