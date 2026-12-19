/* CODE SQUARED auth + API client.
 * Keeps the signed-in user and CSRF token in memory; the session itself is an
 * HttpOnly cookie. Every unsafe request automatically sends X-CSRF-Token.
 */
(function () {
  'use strict';

  var state = { user: null, csrfToken: '', loaded: false, loading: null };
  var configCache = null;

  function emit() {
    try {
      document.dispatchEvent(new CustomEvent('codesquared:auth', { detail: { user: state.user } }));
    } catch (_) { /* older browsers */ }
  }

  function clearAuth() {
    var had = !!state.user || !!state.csrfToken;
    state.user = null;
    state.csrfToken = '';
    if (had) emit();
  }

  function putAuth(data) {
    state.user = data && data.user ? data.user : null;
    state.csrfToken = data && data.csrfToken ? String(data.csrfToken) : '';
    state.loaded = true;
    emit();
  }

  function parseResponse(res) {
    return res.json().catch(function () { return { ok: false, error: 'Invalid response from server (' + res.status + ').' }; });
  }

  function makeError(data, status) {
    var err = new Error((data && data.error) || ('Request failed (' + status + ').'));
    err.status = status;
    err.code = data && data.code;
    err.retryAfter = data && data.retryAfter;
    return err;
  }

  async function me(force) {
    if (!force && state.loaded) {
      return { ok: true, user: state.user, csrfToken: state.csrfToken };
    }
    if (!force && state.loading) return state.loading;
    state.loading = (async function () {
      try {
        var res = await fetch('/api/me', {
          method: 'GET', credentials: 'same-origin', cache: 'no-store',
          headers: { accept: 'application/json' }
        });
        var data = await parseResponse(res);
        var prevUser = state.user;
        var prevToken = state.csrfToken;
        state.loaded = true;
        if (res.ok && data && data.ok) {
          state.user = data.user || null;
          state.csrfToken = data.csrfToken ? String(data.csrfToken) : '';
        } else {
          state.user = null;
          state.csrfToken = '';
        }
        if (prevUser !== state.user || prevToken !== state.csrfToken) emit();
        return { ok: true, user: state.user, csrfToken: state.csrfToken };
      } catch (err) {
        state.loaded = true;
        state.user = null;
        state.csrfToken = '';
        return { ok: false, user: null, csrfToken: '', error: err && err.message ? err.message : 'Network error' };
      } finally {
        state.loading = null;
      }
    })();
    return state.loading;
  }

  async function api(path, opts) {
    opts = opts || {};
    var method = String(opts.method || 'GET').toUpperCase();
    var headers = Object.assign({ accept: 'application/json' }, opts.headers || {});
    var body = opts.body;
    if (body !== undefined && body !== null && typeof body !== 'string' && !(typeof FormData !== 'undefined' && body instanceof FormData)) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(body);
    } else if (typeof body === 'string' && !headers['content-type']) {
      headers['content-type'] = 'application/json';
    }
    var unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    if (unsafe && !opts.noCsrf) {
      if (!state.csrfToken && !state.loaded) await me();
      if (state.csrfToken) headers['x-csrf-token'] = state.csrfToken;
    }
    var res;
    try {
      res = await fetch(path, { method: method, headers: headers, body: body, credentials: 'same-origin', cache: 'no-store' });
    } catch (netErr) {
      var e = new Error('Network error. Check your connection and try again.');
      e.status = 0;
      throw e;
    }
    var data = await parseResponse(res);
    if (!res.ok || (data && data.ok === false)) {
      if (res.status === 401 && path !== '/api/auth/login' && path !== '/api/auth/register' && path !== '/api/me') {
        clearAuth();
      }
      throw makeError(data, res.status);
    }
    return data;
  }

  async function config(force) {
    if (!force && configCache) return configCache;
    try {
      configCache = await api('/api/auth/config', { method: 'GET' });
    } catch (err) {
      configCache = {
        ok: false, db: false, signupEnabled: false, signupRequireInvite: false, bootstrapSuperadmin: false,
        sso: [], turnstileSiteKey: '', error: err.message
      };
    }
    return configCache;
  }

  function register(usernameOrPayload, password, displayName) {
    var payload = (usernameOrPayload && typeof usernameOrPayload === 'object')
      ? Object.assign({}, usernameOrPayload)
      : { username: usernameOrPayload, password: password, displayName: displayName };
    return api('/api/auth/register', { method: 'POST', body: payload }).then(function (data) {
      putAuth(data);
      return data;
    });
  }

  function login(usernameOrPayload, password) {
    var payload = (usernameOrPayload && typeof usernameOrPayload === 'object')
      ? Object.assign({}, usernameOrPayload)
      : { username: usernameOrPayload, password: password };
    return api('/api/auth/login', { method: 'POST', body: payload }).then(function (data) {
      putAuth(data);
      return data;
    });
  }

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST', body: {} });
    } finally {
      clearAuth();
      state.loaded = true;
    }
    return { ok: true };
  }

  function changePassword(currentPassword, newPassword) {
    return api('/api/auth/change-password', { method: 'POST', body: { currentPassword: currentPassword, newPassword: newPassword } });
  }

  function sessions() { return api('/api/auth/sessions', { method: 'GET' }); }
  function revokeOtherSessions() { return api('/api/auth/sessions', { method: 'DELETE' }); }
  function getProfile() { return api('/api/profile', { method: 'GET' }); }
  function updateProfile(payload) { return api('/api/profile', { method: 'POST', body: payload }); }
  function saveProgress(progress) { return api('/api/progress', { method: 'POST', body: { progress: progress } }); }
  function loadProgress() { return api('/api/progress', { method: 'GET' }); }
  function submissions() { return api('/api/submissions', { method: 'GET' }); }
  function plans() { return api('/api/plans', { method: 'GET' }); }
  function requestPlan(plan, organizationName, note) {
    return api('/api/plans/request', { method: 'POST', body: { plan: plan, organizationName: organizationName || '', note: note || '' } });
  }

  function user() { return state.user; }
  function csrfToken() { return state.csrfToken; }
  function isSignedIn() { return !!state.user; }

  window.CodeSquaredAuth = {
    api: api, me: me, config: config, user: user, csrfToken: csrfToken, isSignedIn: isSignedIn,
    register: register, login: login, logout: logout,
    changePassword: changePassword, sessions: sessions, revokeOtherSessions: revokeOtherSessions,
    getProfile: getProfile, updateProfile: updateProfile,
    saveProgress: saveProgress, loadProgress: loadProgress, submissions: submissions,
    plans: plans, requestPlan: requestPlan
  };
})();
