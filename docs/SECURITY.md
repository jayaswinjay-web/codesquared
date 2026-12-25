# Security headers, CSP and isolation

## Headers

`_headers` (main site) and `playground-site/_headers` send:

- `Content-Security-Policy` with `default-src 'self'`, `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'` (main site), `frame-ancestors 'self'`,
  and only the script/style/font/connect hosts needed by the browser compiler,
  authentication and fonts.
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `X-Frame-Options: SAMEORIGIN`
- `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` required by the
  browser runtimes. `/login` and `/register` (including `.html` variants)
  relax these to `same-origin-allow-popups` / `unsafe-none` so Firebase Auth's
  Google popup keeps its opener and can load the cross-origin auth iframe;
  `toolchain-sw.js` applies the same exception when its scope covers those
  document navigations.

`/api/*` responses also send `Cache-Control: no-store`, `X-Robots-Tag:
noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
`X-Frame-Options: DENY` and `Permissions-Policy` from
`functions/api/_middleware.js`.

CSP notes:

- `'unsafe-inline'` is required for the static pages' inline bootstrap scripts
  and styles; `'unsafe-eval'` and `'wasm-unsafe-eval'` are required by the
  browser compiler runtimes and WebAssembly.
- `connect-src`/`script-src`/`frame-src` include only the CDN hosts declared
  by the runtime code (jsDelivr, unpkg, gstatic for Firebase SDKs, Google API
  and the configured Firebase auth domain for Google sign-in popups,
  Cloudflare Turnstile when configured) plus `'self'`/`blob:`/`data:`.

## User code isolation

- Node.js, React and AngularJS user code runs inside an iframe with
  `sandbox="allow-scripts"` (no `allow-same-origin`), so it cannot read the
  parent origin's cookies, local storage or DOM; output returns through
  `postMessage`.
- Python, C/C++, Java, Go, Rust, TypeScript, PHP, Kotlin, R, Scala, SQL,
  Oracle-dialect SQL and PyPy3 run in dedicated Web Workers created from Blob
  URLs or browser-hosted toolchains; the page origin's session cookie is
  `HttpOnly` so scripts cannot read it, and user code has no DOM access.
- Verified practice judging runs on the server via `POST /api/judge`; the
  browser never decides accepted verdicts. Source and test inputs are sent to
  the configured Judge0-compatible execution service and, only if that service
  fails, to the server-side Paiza runner fallback (disable with
  `JUDGE_DISABLE_PAIZA=1`). Mentors use Workers AI only for the problem
  statement, question and any learner-supplied code; hidden tests and reference
  solutions are never included.

## Cookies

- Session cookie `code2_session` is set with `Path=/; HttpOnly; SameSite=Lax;
  Max-Age=...; Secure` when a session is created. Logout clears it with
  `Max-Age=0`.
- SSO state cookie `code2_sso_state` is `HttpOnly; SameSite=Lax; Secure`,
  scoped to `/api/auth/sso/oidc`, with a short lifetime.

## Rate limits

- Sign-in: `loginRateLimit` (20 attempts per IP+identifier per 10 minutes),
  plus per-account lockout after repeated failed passwords.
- Registration: `registerRateLimit` (8 per IP per hour).
- Contact: `POST /api/contact` is same-origin checked, rate-limited by IP
  (5 messages per hour), uses a honeypot field, and verifies Turnstile when
  both Turnstile keys are configured. Messages are stored in D1
  (`contact_requests`) for administrator review in the admin console; no
  automatic email is sent. The old public `mailto:` links were removed so the
  personal Gmail address is no longer exposed.
- Auth and plan-request/contact endpoints also validate same-origin and CSRF
  tokens for unsafe methods where a session is required.
