/* Firebase Auth (Google + email/password) for Code Squared.
 *
 * Loads the Firebase JS SDK from Google's CDN only when the deployment has
 * Firebase configured (FIREBASE_PROJECT_ID + FIREBASE_API_KEY). After sign-in
 * the Firebase ID token is sent to /api/auth/firebase/token, which verifies it
 * server-side and issues our own HttpOnly session cookie. Firebase tokens are
 * never used directly as site sessions.
 */
(function () {
  'use strict';

  var cfg = null;
  var loadPromise = null;
  var SDK_APP = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
  var SDK_AUTH = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

  function log() { try { console.warn.apply(console, arguments); } catch (_) {} }

  function isConfigured() { return !!(cfg && cfg.configured); }

  async function loadSdk() {
    if (!loadPromise) {
      loadPromise = (async function () {
        var res = await fetch('/api/auth/config', { headers: { accept: 'application/json' }, cache: 'no-store' });
        var data = await res.json().catch(function () { return {}; });
        cfg = data.firebase || null;
        if (!isConfigured()) return null;
        var appMod = await import(/* @vite-ignore */ SDK_APP);
        var authMod = await import(/* @vite-ignore */ SDK_AUTH);
        var app = appMod.initializeApp({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId });
        return { authMod: authMod, auth: authMod.getAuth(app) };
      })().catch(function (err) {
        log('Firebase SDK could not be loaded:', err && err.message ? err.message : err);
        return null;
      });
    }
    return loadPromise;
  }

  async function exchange(idToken, dest) {
    var res = await fetch('/api/auth/firebase/token', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ idToken: idToken })
    });
    var data = await res.json().catch(function () { return { ok: false, error: 'Invalid response from server (' + res.status + ').' }; });
    if (!res.ok || data.ok === false) throw new Error(data.error || ('Sign-in failed (' + res.status + ').'));
    if (dest) { location.href = dest; return data; }
    location.reload();
    return data;
  }

  async function google(dest) {
    var sdk = await loadSdk();
    if (!sdk) throw new Error('Firebase sign-in is not available on this deployment.');
    var provider = new sdk.authMod.GoogleAuthProvider();
    provider.setCustomParameters ? provider.setCustomParameters({ prompt: 'select_account' }) : null;
    var cred = await sdk.authMod.signInWithPopup(sdk.auth, provider);
    var idToken = await cred.user.getIdToken(true);
    return exchange(idToken, dest || '/profile');
  }

  async function email(mode, address, password, dest) {
    var sdk = await loadSdk();
    if (!sdk) throw new Error('Firebase sign-in is not available on this deployment.');
    var res;
    if (mode === 'register') {
      var user = await sdk.authMod.createUserWithEmailAndPassword(sdk.auth, String(address).trim(), String(password));
      try {
        if (!user.user.emailVerified && sdk.authMod.sendEmailVerification) {
          await sdk.authMod.sendEmailVerification(user.user);
        }
      } catch (vErr) { log('Verification email failed', vErr); }
      res = user;
    } else {
      res = await sdk.authMod.signInWithEmailAndPassword(sdk.auth, String(address).trim(), String(password));
    }
    var idToken = await res.user.getIdToken(true);
    return exchange(idToken, dest || '/profile');
  }

  window.CodeSquaredFirebase = {
    isConfigured: isConfigured,
    ensure: loadSdk,
    google: google,
    email: email
  };

  /* Auto-bind buttons/forms if present. Buttons must carry data-firebase-* attrs. */
  document.addEventListener('click', function (ev) {
    var el = ev.target instanceof Element ? ev.target.closest('[data-firebase-google]') : null;
    if (!el) return;
    ev.preventDefault();
    var dest = el.getAttribute('data-firebase-dest') || '/profile';
    el.disabled = true;
    google(dest).catch(function (err) {
      el.disabled = false;
      var box = document.getElementById('firebaseMsg');
      if (box) { box.textContent = err && err.message ? err.message : 'Google sign-in failed.'; box.className = 'status err'; }
      else alert(err && err.message ? err.message : 'Google sign-in failed.');
    });
  });
})();