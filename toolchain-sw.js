/* CODE SQUARED — toolchain asset service worker.
 *
 * Two jobs on one registration:
 *
 *  1. Cross-origin isolation (COOP/COEP/CORP), identical to coi-sw.js, so the
 *     blocking/worker compilers work on hosts that cannot send _headers.
 *  2. Serves the in-browser compiler toolchain archives from same-origin URLs:
 *
 *       /toolchains/<asset>          WASM-OJ Go / Rust / TypeScript toolchains
 *       /vendor/kotlin/<asset>       the Kotlin K2 compiler WebAssembly image
 *
 *     These archives are 12–74 MB each, far past what a static host can store
 *     (Cloudflare Pages allows 25 MiB per file), so each one is downloaded
 *     once from its public upstream CDN, verified by the engine against the
 *     digest it pins, and kept in Cache Storage for later visits.
 *
 * Registered from js/runtimes-extra.js (and its playground-site twin). It is a
 * safe superset of coi-sw.js: registering it simply replaces that registration
 * for the same scope.
 */
'use strict';

var CACHE = 'cs-toolchains-v2';

/* Kotlin compiler image + standard library (prebuilt, official K2 compiler
 * translated to WebAssembly with GraalVM Web Image; see vendor/kotlin/NOTICE.md). */
var KOTLIN_BASE = 'https://space-enthusiast.github.io/kotlin-on-web-playground/';
var KOTLIN_FILES = {
  'kotlin-compiler-worker.js.wasm': true,
  'kotlin-stdlib-wasm-js.bin': true
};

/* Scala 3 compiler browser IDE (univalence-xyz/scala3-on-wasm, branch
 * `browser`, Apache 2.0). Every asset under /vendor/scala/assets/ is proxied
 * to the pinned upstream commit; see vendor/scala/README.md. */
var SCALA_BASE = 'https://raw.githubusercontent.com/univalence-xyz/scala3-on-wasm/357051c857d4ffd5d1e1bfc9a56f0cbf5943a325/compiler/browser-ide/assets/';

/* WASM-OJ digest-pinned toolchain assets (@wasm-oj/toolchain-* packages).
 * The Rust archive is ~74 MB, which jsDelivr refuses, so it comes from unpkg;
 * every other file is served by jsDelivr. */
var WOJ_ASSETS = {
  'rust-1.91.1-dev.webc.gz.bin': 'https://unpkg.com/@wasm-oj/toolchain-rust@0.2.1/assets/rust-1.91.1-dev.webc.gz.bin',
  'rust-1.91.1-dev.manifest.json': 'https://cdn.jsdelivr.net/npm/@wasm-oj/toolchain-rust@0.2.1/assets/rust-1.91.1-dev.manifest.json',
  'go-1.26.5-wasip1.webc.gz.bin': 'https://cdn.jsdelivr.net/npm/@wasm-oj/toolchain-go@0.2.1/assets/go-1.26.5-wasip1.webc.gz.bin',
  'go-1.26.5-wasip1.stdlib.gz.bin': 'https://cdn.jsdelivr.net/npm/@wasm-oj/toolchain-go@0.2.1/assets/go-1.26.5-wasip1.stdlib.gz.bin',
  'go-1.26.5-wasip1.manifest.json': 'https://cdn.jsdelivr.net/npm/@wasm-oj/toolchain-go@0.2.1/assets/go-1.26.5-wasip1.manifest.json',
  'typescript-7.0.2.wasm.gz.bin': 'https://cdn.jsdelivr.net/npm/@wasm-oj/toolchain-javascript@0.2.1/assets/typescript-7.0.2.wasm.gz.bin',
  'quickjs-0.15.1.wasm.gz.bin': 'https://cdn.jsdelivr.net/npm/@wasm-oj/toolchain-javascript@0.2.1/assets/quickjs-0.15.1.wasm.gz.bin'
};

function withCoiHeaders(response, immutable, contentType, allowPopups) {
  if (!response || response.type === 'opaque' || response.type === 'opaqueredirect') return response;
  var headers = new Headers(response.headers);
  if (allowPopups) {
    /* Firebase Auth popup sign-in pages: allow the popup to keep its opener
       and avoid loading the cross-origin auth iframe in credentialless mode. */
    headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    headers.set('Cross-Origin-Embedder-Policy', 'unsafe-none');
  } else {
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  }
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  if (contentType) headers.set('Content-Type', contentType);
  if (immutable) headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: headers
  });
}

function isAuthPopupPage(url) {
  if (url.origin !== self.location.origin) return false;
  return ['/login', '/login/', '/login.html', '/register', '/register/', '/register.html'].indexOf(url.pathname) >= 0;
}

/* raw.githubusercontent.com serves everything as text/plain, but module
 * scripts require a JavaScript MIME type and wasm needs application/wasm. */
function mimeFor(path) {
  if (/\.(m?js)$/.test(path)) return 'text/javascript; charset=utf-8';
  if (/\.json$/.test(path)) return 'application/json; charset=utf-8';
  if (/\.wasm$/.test(path)) return 'application/wasm';
  if (/\.zip$/.test(path)) return 'application/zip';
  if (/\.jar$/.test(path)) return 'application/java-archive';
  return 'application/octet-stream';
}

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys
      .filter(function (k) { return k.indexOf('cs-toolchains-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;

  // Chrome throws for a cross-origin only-if-cached request; skip those.
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  // Never interfere with range requests (some CDNs serve wasm that way).
  if (req.headers.has('range')) return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  // --- toolchain archives (same-origin only) ---
  var upstream = null;
  if (url.origin === self.location.origin) {
    if (url.pathname.indexOf('/vendor/kotlin/') === 0) {
      var kt = url.pathname.slice('/vendor/kotlin/'.length);
      if (KOTLIN_FILES[kt]) upstream = KOTLIN_BASE + kt;
    } else if (url.pathname.indexOf('/vendor/scala/assets/') === 0) {
      var sc = url.pathname.slice('/vendor/scala/assets/'.length);
      if (!sc || sc.indexOf('..') >= 0) {
        event.respondWith(new Response('Invalid Scala asset path', { status: 400, headers: { 'Content-Type': 'text/plain' } }));
        return;
      }
      upstream = SCALA_BASE + sc;
    } else if (url.pathname.indexOf('/toolchains/') === 0) {
      var asset = url.pathname.slice('/toolchains/'.length);
      if (WOJ_ASSETS[asset]) {
        upstream = WOJ_ASSETS[asset];
      } else {
        event.respondWith(new Response('Unknown toolchain asset: ' + asset, {
          status: 404, headers: { 'Content-Type': 'text/plain' }
        }));
        return;
      }
    }
  }

  if (upstream) {
    event.respondWith((async function () {
      var cache = await caches.open(CACHE);
      var hit = await cache.match(req);
      if (hit) return withCoiHeaders(hit, true);
      var res = await fetch(upstream, { mode: 'cors' });
      if (!res.ok) return withCoiHeaders(res, false);
      var fixed = withCoiHeaders(res, true, mimeFor(url.pathname));
      try { await cache.put(req, fixed.clone()); } catch (e) { /* quota: still serve */ }
      return fixed;
    })());
    return;
  }

  // --- everything else: add the COOP/COEP/CORP headers (same as coi-sw.js) ---
  // Same-origin documents, scripts, workers and styles are revalidated (cheap
  // 304s when the host sends ETags) so a deployed update is never silently
  // shadowed by a stale HTTP cache entry.
  var passOpts;
  if (url.origin === self.location.origin &&
      (req.destination === 'document' || req.destination === 'script' ||
       req.destination === 'worker' || req.destination === 'style')) {
    passOpts = { cache: 'no-cache' };
  }
  event.respondWith(
    fetch(req, passOpts).then(function (r) {
      return withCoiHeaders(r, false, null, req.mode === 'navigate' && isAuthPopupPage(url));
    }).catch(function () { return fetch(req); })
  );
});