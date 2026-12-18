/* Code Squared — cross-origin isolation service worker.
 *
 * Makes the page cross-origin isolated (SharedArrayBuffer + Atomics) even on
 * hosts that cannot send custom headers: plain `python -m http.server`,
 * VS Code Live Server, GitHub Pages, or a CDN that ignores _headers.
 *
 * It re-serves every response with COOP/COEP/CORP added. That is exactly what
 * Cloudflare Pages does from _headers, so the app behaves identically whether
 * the headers come from the host or from here.
 *
 * Registered only when the page is NOT already isolated (see index.html), so
 * hosts that do send the headers never pay for it.
 */
'use strict';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;

  // Chrome throws if a only-if-cached request is not same-origin; ignore those.
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  // Never interfere with range requests (some CDNs serve wasm that way).
  if (req.headers.has('range')) return;

  event.respondWith(
    fetch(req).then(function (response) {
      // Opaque and redirect responses cannot be rebuilt; pass them through.
      if (response.type === 'opaque' || response.type === 'opaqueredirect') {
        return response;
      }
      var headers = new Headers(response.headers);
      headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
      // Lets COEP accept this resource from any origin (CDN runtimes).
      headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: headers
      });
    }).catch(function () {
      return fetch(req);
    })
  );
});
