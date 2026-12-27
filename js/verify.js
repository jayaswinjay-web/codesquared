/* Public certificate verification page. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  var form = $('verifyForm'), input = $('verifyCode'), btn = $('verifyBtn'),
      statusEl = $('verifyStatus'), out = $('verifyResult');
  if (!form || !input || !out) return;

  function formatIssued(value) {
    var raw = String(value || '').trim();
    if (!raw) return '—';
    var iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw;
    var d = new Date(iso);
    if (isNaN(d.getTime())) return raw;
    try {
      return d.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' });
    } catch (_) {
      return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    }
  }

  function setStatus(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
  }

  function setBusy(busy) {
    if (btn) { btn.disabled = busy; btn.textContent = busy ? 'Verifying…' : 'Verify certificate'; }
    if (input) input.disabled = busy;
  }

  function render(cert) {
    var active = cert.status === 'active';
    var badge = active
      ? '<span class="verify-badge valid"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>Valid certificate</span>'
      : '<span class="verify-badge revoked"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>Credential revoked</span>';
    var qWord = Number(cert.answered) === 1 ? 'question' : 'questions';
    var note = active
      ? 'This confirms that credential <strong>' + esc(cert.code) + '</strong> is recorded in the CODE SQUARED verification registry and is active. The credential was issued to the signed-in account named above for the Quiz Sprint practice game; scores are recorded from the browser quiz attempt.'
      : 'This credential was revoked' + (cert.revokedAt ? ' on ' + esc(formatIssued(cert.revokedAt)) : '') + (cert.revokedReason ? ' (' + esc(cert.revokedReason) + ')' : '') + '. It is no longer an active CODE SQUARED credential.';
    out.innerHTML =
      '<article class="verify-card">' +
        badge +
        '<p class="verify-kicker">CODE SQUARED &#183; Quiz Sprint</p>' +
        '<h2>Certificate of Completion</h2>' +
        '<p class="verify-holder">' + esc(cert.holder) + '</p>' +
        '<p class="verify-line">completed the CODE SQUARED Quiz Sprint on ' + esc(formatIssued(cert.issuedAt)) +
        ' and answered ' + esc(cert.score) + ' of ' + esc(cert.answered) + ' ' + qWord + ' correctly.</p>' +
        '<dl class="verify-grid">' +
          '<div><dt>Credential ID</dt><dd class="mono">' + esc(cert.code) + '</dd></div>' +
          '<div><dt>Status</dt><dd>' + (active ? 'Active' : 'Revoked') + '</dd></div>' +
          '<div><dt>Score</dt><dd>' + esc(cert.score) + ' / ' + esc(cert.answered) + ' correct</dd></div>' +
          '<div><dt>Issued</dt><dd>' + esc(formatIssued(cert.issuedAt)) + '</dd></div>' +
        '</dl>' +
        '<p class="verify-note">' + note + '</p>' +
        '<div class="verify-actions"><a class="btn primary" href="/games">Open Games</a><a class="btn" href="/verify">Verify another certificate</a></div>' +
      '</article>';
  }

  function lookup(rawCode) {
    var code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      setStatus('Enter a certificate ID to verify.', 'warn');
      out.innerHTML = '';
      if (input) input.focus();
      return;
    }
    input.value = code;
    setStatus('Checking the verification registry…', '');
    setBusy(true);
    try { history.replaceState(null, '', '/verify?code=' + encodeURIComponent(code)); } catch (_) {}
    fetch('/api/quiz-certificate?code=' + encodeURIComponent(code), { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(function (res) {
        return res.json().catch(function () { return { ok: false, error: 'Invalid response from the verification service.' }; })
          .then(function (data) { return { res: res, data: data }; });
      })
      .then(function (result) {
        setBusy(false);
        var data = result.data || {};
        if (!result.res.ok || !data.ok || !data.certificate) {
          var msg = data.error || 'No certificate was found with that ID.';
          setStatus('', '');
          out.innerHTML = '<div class="verify-empty" role="alert">' + esc(msg) + '</div>';
          return;
        }
        setStatus('', '');
        render(data.certificate);
      })
      .catch(function () {
        setBusy(false);
        setStatus('Could not reach the verification service. Check your connection and try again.', 'err');
      });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    lookup(input ? input.value : '');
  });

  var params = new URLSearchParams(location.search);
  var initial = params.get('code') || '';
  if (initial) lookup(initial);
})();
