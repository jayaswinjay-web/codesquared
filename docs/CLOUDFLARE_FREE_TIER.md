# Cloudflare Free Tier

This project is designed to deploy on Cloudflare's free plan only.

## Used services (free)

- **Cloudflare Pages (Free)**: hosts the static site (HTML/CSS/JS/WASM assets fetched from CDNs by the browser runtimes). No mandatory Workers paid plan required for the current static-first version.
- **Browser runtimes (WebAssembly/JS)**: Python (Pyodide), C/C++ (Clang WASM), Java (CheerpJ/TeaVM-based runtime already used by the playground), JS/React run in the browser. No paid code execution API.
- **Browser storage**: `localStorage` and `IndexedDB` for guest progress, saved code, bookmarks, and profile settings.
- **Static JSON**: problem/course/content data is served as static files.

## Optional future (still free-tier compatible, not required now)

- **Cloudflare Pages Functions / Workers**: lightweight APIs (session checks, progress sync) within free limits.
- **Cloudflare D1**: relational data for accounts/progress/contests. Use migrations and pagination; respect free quotas.
- **Cloudflare KV**: optional caching/non-critical temporary data.
- **Cloudflare Turnstile**: bot protection on forms.

## Not used / prohibited

No paid VPS, no paid DB, no paid Redis, no paid Judge0/execution APIs, no paid auth/AI services, no always-running backend server.

## Limits (verify before production changes)

Always verify current official limits before relying on them:
- Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- D1 pricing/limits: https://developers.cloudflare.com/d1/platform/pricing/
- Workers pricing/limits: https://developers.cloudflare.com/workers/platform/pricing/

As of this repo snapshot (verify live): Pages free plan supports static sites with generous request/bandwidth limits and file size limits; Workers/D1/KV have daily/monthly/request quotas. Design for quota-aware usage and graceful degradation.

## Deployment

- Build command: none
- Output directory: repository root (`/`)
- Deploy: `npx wrangler pages deploy . --project-name=codesquared`
- The `_headers` file provides COOP/COEP for cross-origin isolation.

## Usage-aware design

- Runtimes are lazy-loaded from public CDNs and cached by browser.
- Large content is split into static JSON files (not one huge JS bundle).
- No background polling required.
- Guest mode works with no account/backend.
- Server-side judging is not claimed by the static version; local/sample test execution is used.
