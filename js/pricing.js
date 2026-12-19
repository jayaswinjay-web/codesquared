/* Pricing page: honest plan requests, optional configured payment links. */
(function () {
  'use strict';

  var auth = window.CodeSquaredAuth;
  var $ = function (id) { return document.getElementById(id); };
  var state = { user: null, plans: null };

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
    if (data && data.billingNote) {
      note.hidden = false;
      note.textContent = data.billingNote;
    }
    if (links.institution) {
      var payI = $('payInstitutionLink');
      payI.href = links.institution;
      payI.hidden = false;
      $('institutionNote').textContent = 'A payment link is configured for this deployment. You can continue to payment there, or submit a request and an administrator will confirm your seats.';
    }
    if (links.enterprise) {
      var payE = $('payEnterpriseLink');
      payE.href = links.enterprise;
      payE.hidden = false;
      $('enterpriseNote').textContent = 'A payment link is configured for this deployment. You can continue to payment there, or submit a request to arrange Enterprise onboarding.';
    }
    if (sales) {
      var contact = $('contactSalesLink');
      contact.href = 'mailto:' + sales + '?subject=' + encodeURIComponent('CODE SQUARED Enterprise plan');
      contact.hidden = false;
    }
  }

  function applyUser(user) {
    state.user = user || null;
    var signin = $('requestSignin'), form = $('requestForm'), blocked = $('requestBlocked');
    var planSelect = $('reqPlan'), orgInput = $('reqOrg'), orgHint = $('reqOrgHint'), planHint = $('reqPlanHint');

    if (user) {
      var cta = $('singleCta');
      cta.href = (user.role === 'superadmin' || user.role === 'org_admin') ? '/admin' : (user.role === 'instructor' ? '/institution' : '/profile');
      cta.textContent = 'Open your account';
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
        var instOpt = planSelect.querySelector('option[value="institution"]');
        if (instOpt) instOpt.disabled = true;
        orgInput.value = user.institution.name;
        orgInput.readOnly = true;
        orgHint.textContent = 'Your institution name is used for this upgrade request.';
        planHint.textContent = 'Organization admins can request an Enterprise upgrade for ' + user.institution.name + '.';
        return;
      }
    } else {
      signin.hidden = false; form.hidden = true; blocked.hidden = true;
      return;
    }
    // Individual/student request.
    signin.hidden = true; form.hidden = false; blocked.hidden = true;
    var opt = planSelect.querySelector('option[value="institution"]');
    if (opt) opt.disabled = false;
    orgInput.readOnly = false;
    orgHint.textContent = 'Shown to the super admin reviewing your request.';
    planHint.textContent = 'Approval creates a new institution and makes your account its organization admin.';
  }

  function preselectPlan(plan) {
    var user = state.user;
    if (!user) {
      $('requestSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (user.role === 'org_admin' && user.institution) plan = 'enterprise';
    var select = $('reqPlan');
    if (plan && select.querySelector('option[value="' + plan + '"]')) select.value = plan;
    $('requestSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(function () {
      var org = $('reqOrg');
      if (document.activeElement !== org) {
        if (org.readOnly) $('reqNote').focus(); else org.focus();
      }
    }, 320);
  }

  async function onSubmit(ev) {
    ev.preventDefault();
    var user = state.user;
    if (!user) { $('requestSection').scrollIntoView({ behavior: 'smooth' }); return; }
    var plan = $('reqPlan').value;
    var org = $('reqOrg').value.trim();
    var note = $('reqNote').value.trim();
    var orgUpgrade = user.role === 'org_admin' && user.institution;
    if (!orgUpgrade && org.length < 2) {
      setMsg('Enter your organization name (at least 2 characters).');
      $('reqOrg').focus();
      return;
    }
    var btn = $('reqSubmitBtn');
    btn.disabled = true;
    setMsg('Submitting request...');
    try {
      await auth.requestPlan(plan, orgUpgrade ? user.institution.name : org, note);
      setMsg('Request submitted. A super admin will review it; check your admin or profile panel later for your new role.', true);
      $('reqNote').value = '';
      if (!orgUpgrade) {
        $('reqSubmitBtn').textContent = 'Submit another request';
      }
      var noteBox = $('planNotice');
      noteBox.hidden = false;
      noteBox.className = 'alert success';
      noteBox.textContent = 'Your ' + (plan === 'enterprise' ? 'Enterprise' : 'Institution') + ' plan request is pending review. No payment has been taken.';
    } catch (err) {
      if (err && err.status === 401) {
        location.href = '/login?next=' + encodeURIComponent('/pricing');
        return;
      }
      setMsg(err && err.message ? err.message : 'Could not submit the request.');
    }
    btn.disabled = false;
  }

  async function init() {
    $('requestInstitutionBtn').addEventListener('click', function () { preselectPlan('institution'); });
    $('requestEnterpriseBtn').addEventListener('click', function () { preselectPlan('enterprise'); });
    $('institutionCompareBtn').addEventListener('click', function () { $('compare').scrollIntoView({ behavior: 'smooth' }); });
    $('requestForm').addEventListener('submit', onSubmit);
    $('reqPlan').addEventListener('change', function () {
      var plan = $('reqPlan').value;
      if (state.user && state.user.role === 'org_admin' && state.user.institution) return;
      $('reqPlanHint').textContent = plan === 'enterprise'
        ? 'Enterprise requests are custom-quoted and can include SSO onboarding.'
        : 'Approval creates a new institution with a default 100 seats and makes your account its organization admin.';
    });

    var results = await Promise.all([
      auth.plans().catch(function (err) { return { ok: false, error: err && err.message }; }),
      auth.me().catch(function () { return { ok: false, user: null }; })
    ]);
    if (results[0] && results[0].ok !== false) applyPlanData(results[0]);
    applyUser(results[1] && results[1].user ? results[1].user : null);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
