/* Pricing page: honest plan requests, optional configured payment links. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };
  var state = { user: null, plans: null };
  var TIER_BATCH = { institution_100: '100 students', institution_300: '300 students' };

  function setMsg(text, ok) {
    var el = $('reqMsg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status ' + (ok ? 'ok' : (text ? 'err' : ''));
  }

  function applyPlanData(data) {
    state.plans = data;
    var links = (data && data.paymentLinks) || {};
    var sales = data && data.salesEmail || '';
    var note = $('planNotice');
    if (data && data.billingNote && note) {
      note.hidden = false;
      note.textContent = data.billingNote;
    }
    if (links.institution) {
      var payI = $('payInstitutionLink');
      var instNote = $('institutionNote');
      if (payI) {
        payI.href = links.institution;
        payI.hidden = false;
      }
      if (instNote) instNote.textContent = 'A payment link is configured for this deployment. You can continue to payment there, or submit a request and an administrator will confirm your seats.';
    }
    if (links.enterprise) {
      var payE = $('payEnterpriseLink');
      var entNote = $('enterpriseNote');
      if (payE) {
        payE.href = links.enterprise;
        payE.hidden = false;
      }
      if (entNote) entNote.textContent = 'A payment link is configured for this deployment. You can continue to payment there, or submit a request to arrange Enterprise onboarding.';
    }
    if (sales) {
      var contact = $('contactSalesLink');
      if (contact) {
        contact.href = 'mailto:' + sales + '?subject=' + encodeURIComponent('CODE SQUARED Enterprise plan');
        contact.hidden = false;
      }
    }
  }

  function setInstitutionOptionsDisabled(disabled) {
    var planSelect = $('reqPlan');
    if (!planSelect) return;
    planSelect.querySelectorAll('option[value^="institution"]').forEach(function (opt) {
      opt.disabled = !!disabled;
    });
  }

  function applyUser(user) {
    state.user = user || null;
    var signin = $('requestSignin'), form = $('requestForm'), blocked = $('requestBlocked');
    var planSelect = $('reqPlan'), orgInput = $('reqOrg'), orgHint = $('reqOrgHint'), planHint = $('reqPlanHint');
    if (!signin || !form || !blocked || !planSelect || !orgInput || !orgHint || !planHint) return;

    if (user) {
      var cta = $('singleCta');
      if (cta) {
        cta.href = (user.role === 'superadmin' || user.role === 'org_admin') ? '/admin' : (user.role === 'instructor' ? '/institution' : '/profile');
        cta.textContent = 'Open your account';
      }
      var signinLink = $('requestSigninLink');
      if (signinLink) signinLink.href = '/login?next=' + encodeURIComponent('/pricing');

      if (user.role === 'superadmin') {
        signin.hidden = true; form.hidden = true; blocked.hidden = false;
        blocked.innerHTML = 'Super admin accounts review plan requests in the <a class="link" href="/admin#plan-requests">admin console</a>.';
        return;
      }
      if (user.institution && user.role !== 'org_admin') {
        signin.hidden = true; form.hidden = true; blocked.hidden = false;
        blocked.textContent = 'Your account belongs to ' + user.institution.name + '. Ask your organization admin to request a plan change from the admin console.';
        return;
      }
      if (user.role === 'org_admin' && user.institution) {
        if (user.institution.plan === 'enterprise') {
          signin.hidden = true; form.hidden = true; blocked.hidden = false;
          blocked.textContent = 'Your institution (' + user.institution.name + ') is already on the Enterprise plan.';
          return;
        }
        blocked.hidden = true; signin.hidden = true; form.hidden = false;
        planSelect.value = 'enterprise';
        setInstitutionOptionsDisabled(true);
        orgInput.value = user.institution.name;
        orgInput.readOnly = true;
        orgHint.textContent = 'Your institution name is used for this upgrade request.';
        planHint.textContent = 'Organization admins can request an Enterprise upgrade for ' + user.institution.name + '.';
        return;
      }
    } else {
      signin.hidden = false; form.hidden = true; blocked.hidden = true;
      setInstitutionOptionsDisabled(false);
      return;
    }
    // Individual/student request.
    signin.hidden = true; form.hidden = false; blocked.hidden = true;
    setInstitutionOptionsDisabled(false);
    orgInput.readOnly = false;
    orgHint.textContent = 'Shown to the super admin reviewing your request.';
    planHint.textContent = 'Approval creates a new institution with the matching seat count once approved.';
  }

  function batchForPlan(plan) {
    return TIER_BATCH[plan] || '';
  }

  function addBatchToNote(note, batch) {
    if (!batch) return note;
    if (note.indexOf(batch) !== -1) return note;
    return (note ? note + '\n' : '') + 'Batch: ' + batch;
  }

  function preselectPlan(plan, batch) {
    var section = $('requestSection');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var user = state.user;
    if (!user) {
      var signinLink = $('requestSigninLink');
      if (signinLink) signinLink.focus({ preventScroll: true });
      return;
    }
    if (user.role === 'org_admin' && user.institution) plan = 'enterprise';
    var select = $('reqPlan');
    if (select && plan && select.querySelector('option[value="' + plan + '"]')) {
      select.value = plan;
    }
    var note = $('reqNote');
    if (note) {
      var chosenBatch = batch || batchForPlan(select ? select.value : '');
      if (chosenBatch) note.value = addBatchToNote(note.value, chosenBatch);
    }
    var planHint = $('reqPlanHint');
    if (planHint) {
      var current = select ? select.value : '';
      planHint.textContent = current === 'enterprise'
        ? 'Enterprise requests are custom-quoted and can include SSO onboarding.'
        : 'Approval creates a new institution with ' + (current === 'institution_300' ? '300' : '100') + ' seats and makes your account its organization admin.';
    }
    setTimeout(function () {
      var org = $('reqOrg');
      if (!org) return;
      if (document.activeElement !== org) {
        if (org.readOnly && $('reqNote')) $('reqNote').focus();
        else org.focus();
      }
    }, 320);
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    var user = state.user;
    if (!user) { $('requestSection').scrollIntoView({ behavior: 'smooth' }); return; }
    var selected = $('reqPlan').value;
    var plan = selected.indexOf('institution') === 0 ? 'institution' : selected;
    var org = $('reqOrg').value.trim();
    var note = $('reqNote').value.trim();
    var batch = batchForPlan(selected);
    if (plan === 'institution') note = addBatchToNote(note, batch);
    var orgUpgrade = user.role === 'org_admin' && user.institution;
    if (!orgUpgrade && org.length < 2) {
      setMsg('Enter your organization name (at least 2 characters).');
      $('reqOrg').focus();
      return;
    }
    var btn = $('reqSubmitBtn');
    if (btn) btn.disabled = true;
    setMsg('Submitting request...');
    try {
      await auth.requestPlan(plan, orgUpgrade ? user.institution.name : org, note);
      setMsg('Request submitted. A super admin will review it; check your admin or profile panel later for your new role.', true);
      $('reqNote').value = '';
      if (btn && !orgUpgrade) {
        btn.textContent = 'Submit another request';
      }
      var noteBox = $('planNotice');
      if (noteBox) {
        noteBox.hidden = false;
        noteBox.className = 'alert success';
        noteBox.textContent = 'Your ' + (plan === 'enterprise' ? 'Enterprise' : 'Institution') + ' plan request is pending review. No payment has been taken.';
      }
    } catch (err) {
      if (err && err.status === 401) {
        location.href = '/login?next=' + encodeURIComponent('/pricing');
        return;
      }
      setMsg(err && err.message ? err.message : 'Could not submit the request.');
    }
    if (btn) btn.disabled = false;
  }

  async function init() {
    // Optional legacy hooks: only bind when present so the page never throws.
    var instBtn = $('requestInstitutionBtn');
    if (instBtn) instBtn.addEventListener('click', function () { preselectPlan('institution_100'); });
    var entBtn = $('requestEnterpriseBtn');
    if (entBtn) entBtn.addEventListener('click', function () { preselectPlan('enterprise'); });
    var compareBtn = $('institutionCompareBtn');
    if (compareBtn) compareBtn.addEventListener('click', function () {
      var compare = $('compare');
      if (compare) compare.scrollIntoView({ behavior: 'smooth' });
    });

    document.querySelectorAll('[data-request]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        preselectPlan(btn.getAttribute('data-request'), btn.getAttribute('data-batch') || '');
      });
    });

    var requestForm = $('requestForm');
    if (requestForm) requestForm.addEventListener('submit', onSubmit);
    var reqPlan = $('reqPlan');
    if (reqPlan) {
      reqPlan.addEventListener('change', function () {
        var plan = reqPlan.value;
        if (state.user && state.user.role === 'org_admin' && state.user.institution) return;
        var hint = $('reqPlanHint');
        if (!hint) return;
        hint.textContent = plan === 'enterprise'
          ? 'Enterprise requests are custom-quoted and can include SSO onboarding.'
          : 'Approval creates a new institution with ' + (plan === 'institution_300' ? '300' : '100') + ' seats and makes your account its organization admin.';
      });
    }

    if (!auth) return;
    var results = await Promise.all([
      auth.plans().catch(function (err) { return { ok: false, error: err && err.message }; }),
      auth.me().catch(function () { return { ok: false, user: null }; })
    ]);
    if (results[0] && results[0].ok !== false) applyPlanData(results[0]);
    applyUser(results[1] && results[1].user ? results[1].user : null);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
