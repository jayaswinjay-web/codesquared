/* Student (India) verification upload page. All document data goes straight to
   the audited upload API; never through email, analytics or public assets. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var alertBox = $('svAlert');
  var loading = $('svLoading');
  var content = $('svContent');
  var statusEl = $('svStatus');
  var detailEl = $('svDetail');
  var form = $('svForm');
  var tokenEl = $('svToken');
  var fileEl = $('svFile');
  var submitBtn = $('svSubmit');

  function show(message, isError) {
    alertBox.textContent = message || '';
    alertBox.hidden = !message;
    alertBox.classList.toggle('error', !!isError);
  }

  function statusText(status) {
    return ({
      pending_upload: 'Waiting for ID upload',
      pending_review: 'Waiting for manual review',
      approved: 'Approved',
      rejected: 'Not approved',
      needs_more_info: 'More information needed'
    })[status] || status || 'Not started';
  }

  async function init() {
    try {
      await window.CodeSquaredAuth.me();
    } catch (_) {
      loading.hidden = true;
      show('Sign in to use your upload link.', true);
      return;
    }
    var token = new URLSearchParams(location.search).get('token') || '';
    var path = '/api/student-verification' + (token ? '?token=' + encodeURIComponent(token) : '');
    try {
      var data = await window.CodeSquaredAuth.api(path, { method: 'GET' });
      loading.hidden = true;
      content.hidden = false;
      var verification = data.verification || null;
      statusEl.textContent = statusText(verification && verification.status);
      var bits = [];
      if (data.pendingRequest) bits.push('Student (India) plan request is pending review.');
      if (verification && verification.uploadedAt) bits.push('Uploaded ' + verification.uploadedAt + '.');
      if (verification && verification.reasonCode) bits.push('Reason: ' + verification.reasonCode.replace(/_/g, ' '));
      if (verification && verification.verifiedUntil) bits.push('Verified until ' + verification.verifiedUntil + '.');
      detailEl.textContent = bits.join(' ');
      if (data.token && data.token.valid && (!verification || verification.status === 'pending_upload')) {
        tokenEl.value = token;
        form.hidden = false;
      } else if (verification && verification.status === 'pending_review') {
        show('Your ID has been uploaded and is waiting for manual review.');
      }
    } catch (err) {
      loading.hidden = true;
      content.hidden = false;
      show(err && err.message ? err.message : 'Could not load verification status.', true);
    }
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    var file = fileEl.files && fileEl.files[0];
    if (!file) { show('Choose a student ID file first.', true); return; }
    submitBtn.disabled = true;
    show('Uploading...');
    try {
      var body = new FormData();
      body.append('token', tokenEl.value);
      body.append('file', file, file.name);
      await window.CodeSquaredAuth.api('/api/student-verification/upload', { method: 'POST', body: body });
      form.hidden = true;
      statusEl.textContent = statusText('pending_review');
      show('Student ID uploaded. It is now waiting for manual review.');
    } catch (err) {
      show(err && err.message ? err.message : 'Upload failed.', true);
    } finally {
      submitBtn.disabled = false;
    }
  });

  init();
})();
