# Cloudflare Free Tier

This project is designed to deploy on Cloudflare Pages with usage-aware limits.

## Used services

- **Cloudflare Pages**: static site (HTML/CSS/JS/WASM assets fetched from CDNs by browser runtimes) plus Pages Functions for auth, progress, judging and enterprise APIs.
- **Browser runtimes (WebAssembly/JS)**: Python (Pyodide), C/C++ (Clang WASM), Java (TeaVM), C# subset interpreter, Node.js/React sandboxes, JTS GO and additional playground languages. No paid browser compiler API is required.
- **Browser storage**: `localStorage` and `IndexedDB` for saved code, bookmarks and lesson progress preferences.
- **Static JSON**: problem/course content data is served from `data/` after session verification.
- **Cloudflare D1**: relational data for accounts, progress, submissions, institutions, classes, batches, awards, certificates, audit and settings.

## Optional configuration

- **Cloudflare Turnstile**: bot protection on login/register when site and secret keys are configured.
- **Judge0-compatible execution service**: required for practice verification (`JUDGE_API_URL`, default public endpoint; optional `JUDGE_API_KEY` and fallback endpoint `JUDGE_FALLBACK_URL`).
- **Firebase Auth / Cloudflare Access / generic OIDC**: optional sign-in providers.
- **Payment links**: optional, shown on pricing only when configured; otherwise billing is request/review only.
- **Cloudflare KV**: not required.

## Not used

No paid VPS, no paid database, no paid Redis, no paid auth/AI services, no always-running backend server. Self-hosted judging is optional and external to this repository.

## Limits (verify before production changes)

Always verify current official limits before relying on them:
- Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- D1 pricing/limits: https://developers.cloudflare.com/d1/platform/pricing/
- Workers pricing/limits: https://developers.cloudflare.com/workers/platform/pricing/

As of this repo snapshot (verify live): Pages supports static sites with generous request/bandwidth limits and file size limits; Workers/D1 have daily/monthly request quotas. Design for quota-aware usage and graceful degradation.

## Deployment

- Build command: none
- Output directory: repository root (`/`)
- Deploy: `npx wrangler pages deploy . --project-name=codesquared`
- The `_headers` file provides COOP/COEP for cross-origin isolation.

## Usage-aware design

- Runtimes are lazy-loaded from public CDNs and cached by the browser.
- Large content is split into static JSON files (not one huge JS bundle).
- No background polling required.
- Learning and practice routes require sign-in; protected data returns 401/302 when signed out.
- Practice verification runs against the configured Judge0-compatible service; browser runtimes remain for exploration and lesson examples.
