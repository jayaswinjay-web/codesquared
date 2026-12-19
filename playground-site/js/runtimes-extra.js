/* Code Squared — extra runtime wiring for the additional playground
 * languages (Go, Rust, TypeScript via WASM-OJ; PHP via php-wasm; Kotlin
 * via K2/Wasm; R via webR; SQL/Oracle via sql.js; AngularJS; PyPy3 fallback).
 *
 * Loaded after app.js and before the other js/* engine scripts. It:
 *
 *   1. Unconditionally registers /toolchain-sw.js on HTTPS/localhost so
 *      /toolchains/* and /vendor/kotlin/* assets are served from the SW
 *      (safe superset of coi-sw.js, which it replaces for the same scope).
 *   2. Ensures runtime state entries exist for the new languages when the
 *      host page did not come from app.js.
 *
 * Pure static / Cloudflare Pages friendly: all heavy assets (Rust webc,
 * Kotlin wasm, Go stdlib, PHP wasm, R wasm) are fetched from CDNs and
 * proxied by the service worker — never stored as Pages assets.
 */
(function () {
  'use strict';

  function registerToolchainSW() {
    var isSecure = (location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1' ||
      location.hostname === '[::1]');
    if (!isSecure) return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/toolchain-sw.js', { scope: '/' }).catch(function () {
      /* Host without service worker support: the app still runs with the
         headers the host sends. */
    });
  }

  function ensureRuntimeState() {
    var CS_APP = window.CS_APP;
    if (!CS_APP || !CS_APP.runtimeState) return;
    var st = CS_APP.runtimeState;
    ['go', 'rust', 'typescript', 'php', 'kotlin', 'r', 'scala', 'sql', 'oracle', 'angular', 'pypy']
      .forEach(function (l) { if (!(l in st)) st[l] = 'idle'; });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      registerToolchainSW();
      ensureRuntimeState();
    });
  } else {
    registerToolchainSW();
    ensureRuntimeState();
  }
})();
