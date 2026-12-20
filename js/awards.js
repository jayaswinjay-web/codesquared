/* Student achievements view: data comes only from /api/student/awards. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };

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

  function stat(label, value, hint) {
    return '<div class="stat-card"><div class="stat-label">' + esc(label) + '</div>' +
      '<div class="stat-value">' + esc(value) + '</div>' +
      (hint ? '<div class="stat-hint">' + esc(hint) + '</div>' : '') + '</div>';
  }

  function render(data) {
    var s = data.stats || {};
    $('awardStats').innerHTML = [
      stat('Problems solved', s.solvedCount || 0, 'Verified progress'),
      stat('XP', s.xp || 0, 'Recorded on your account'),
      stat('Day streak', s.streak || 0, 'Recorded on your account'),
      stat('Medals & awards', s.awards || 0, 'Issued by staff'),
      stat('Certificates', s.certificates || 0, 'Verifiable by code'),
      stat('Batches', s.batches || 0, 'Cohorts you joined')
    ].join('');

    var awardedIds = {};
    (data.awards || []).forEach(function (a) { awardedIds[a.definitionId] = true; });
    $('medalGrid').innerHTML = (data.definitions || []).map(function (d) {
      var earned = !!awardedIds[d.id];
      var eligible = !!d.eligibility;
      return '<article class="medal ' + (earned ? 'earned' : 'locked') + '">' +
        '<span class="tier">' + esc(d.tier) + ' ' + esc(categoryLabel(d.category)) + '</span>' +
        '<h3>' + esc(d.name) + '</h3><p>' + esc(d.description || d.code) + '</p>' +
        '<p style="margin-top:10px">' + (earned ? 'Issued to you' : eligible ? 'Eligible - ask your institution to issue it' : 'Not yet eligible') + '</p>' +
        '</article>';
    }).join('') || '<p class="small muted">No award definitions are active yet.</p>';

    $('issuedList').innerHTML = (data.awards || []).length
      ? (data.awards || []).map(function (a) {
          return '<div class="cert-row"><strong>' + esc(a.name || a.code) + '</strong>' +
            '<div class="small muted">' + esc(a.tier) + ' ' + esc(categoryLabel(a.category)) + ' &#183; issued ' + esc(fmt(a.issuedAt)) +
            (a.batchName ? ' &#183; ' + esc(a.batchName) : '') + '</div>' +
            (a.note ? '<p class="small" style="margin:6px 0 0">' + esc(a.note) + '</p>' : '') + '</div>';
        }).join('')
      : '<p class="small muted">No awards have been issued to you yet.</p>';

    $('batchList').innerHTML = (data.batches || []).length
      ? (data.batches || []).map(function (b) {
          return '<div class="cert-row"><strong>' + esc(b.name) + '</strong>' +
            '<div class="small muted">Code ' + esc(b.code) + ' &#183; ' + esc(b.memberCount) + ' members' +
            (b.className ? ' &#183; ' + esc(b.className) : '') + '</div></div>';
        }).join('')
      : '<p class="small muted">You have not joined a batch yet. Ask your teacher for a class or batch code.</p>';

    $('certList').innerHTML = (data.certificates || []).length
      ? (data.certificates || []).map(function (c) {
          return '<div class="cert-row"><strong>' + esc(c.title) + '</strong>' +
            '<div class="small muted">' + esc(c.institutionName || 'CODE SQUARED') +
            (c.batchName ? ' &#183; ' + esc(c.batchName) : '') + ' &#183; issued ' + esc(fmt(c.issuedAt)) + '</div>' +
            '<div class="small" style="margin-top:6px">Verify: <span class="code-chip">' + esc(c.verificationCode) + '</span></div></div>';
        }).join('')
      : '<p class="small muted">No institution certificates have been issued yet.</p>';
  }

  function showAlert(text, kind) {
    var el = $('awardsAlert');
    if (!el) return;
    el.hidden = !text;
    el.className = 'alert ' + (kind || 'info');
    el.textContent = text || '';
  }

  function boot() {
    if (!auth) { $('awardsLoading').hidden = true; $('awardsDenied').hidden = false; return; }
    auth.api('/api/student/awards').then(function (data) {
      $('awardsLoading').hidden = true;
      $('awardsApp').hidden = false;
      render(data);
    }).catch(function (err) {
      $('awardsLoading').hidden = true;
      if (err && err.status === 401) {
        $('awardsDenied').hidden = false;
      } else {
        showAlert((err && err.message) || 'Achievements could not be loaded.', 'error');
        $('awardsApp').hidden = false;
      }
    });

    $('verifyForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var code = $('verifyCode').value.trim();
      var msg = $('verifyMsg');
      var out = $('verifyResult');
      out.hidden = true;
      if (!code) { msg.textContent = 'Enter a verification code.'; msg.className = 'status err'; return; }
      msg.textContent = 'Checking...';
      msg.className = 'status';
      fetch('/api/certificates/verify?code=' + encodeURIComponent(code), { credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          if (!res.ok || !res.data.ok) throw new Error((res.data && res.data.error) || 'Certificate not found.');
          var c = res.data.certificate;
          out.innerHTML = '<strong>' + esc(c.title) + '</strong>' +
            '<div class="small">' + esc(c.holder) + ' &#183; ' + esc(c.institution || 'CODE SQUARED') +
            (c.batch ? ' &#183; ' + esc(c.batch) : '') + '</div>' +
            '<div class="small muted">Issued ' + esc(fmt(c.issuedAt)) + ' &#183; status ' + esc(c.status) + '</div>' +
            (c.note ? '<p class="small">' + esc(c.note) + '</p>' : '');
          out.hidden = false;
          msg.textContent = c.status === 'active' ? 'Certificate is valid.' : 'Certificate is revoked.';
          msg.className = 'status ' + (c.status === 'active' ? 'ok' : 'err');
        })
        .catch(function (err) { msg.textContent = err.message || 'Verification failed.'; msg.className = 'status err'; });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
