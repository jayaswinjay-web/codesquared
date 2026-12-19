# Architecture

## Static-first (Cloudflare Pages free)

CODE SQUARED is a static web application hosted on Cloudflare Pages. The compiler
runtime is preserved as `app.js`/`jts-lang.js`/workers and used by:

- Main-site playground page: `playground.html` (same-origin, also used for problem/lesson/challenge/game embeds)
- Standalone compiler site: `playground-site/` deployed as `playgroundofcodesquared.pages.dev`

### Frontend
- Static HTML pages: landing, practice/problem, learn, contests/compete/interview/challenges/games, pricing, login, profile, institution, admin, docs pages.
- Shared styles: `styles.css` (compiler), `landing.css`, `css/site.css`, `css/enterprise.css`.
- Shared client JS: `js/site.js`, `js/auth.js`, `js/practice.js`, `js/problem.js`, `js/profile.js`, `js/login.js`, `js/pricing.js`, `js/admin.js`, `js/institution.js`.
- Content: static JSON under `data/`.

### Execution
- Code execution uses existing browser runtimes (WebAssembly/JS).
- Python: Pyodide (CDN, cached).
- C/C++: Clang WASM toolchain (CDN, cached).
- Java: existing Java WASM runtime.
- Node/JS/React/JTS: browser-side runtimes.
- No paid execution API.

### Judging model (honest)
- **Local/sample execution**: supported now. The browser runs visible sample tests and custom input.
- **Server-verified hidden judging**: not implemented. Hidden tests are not exposed as secure judging.
- **Public leaderboard**: intentionally paused. Progress and submission statuses can currently be supplied by the browser, so they are not trustworthy ranking inputs. The API returns an explicit unavailable state rather than publishing manipulable XP, streak, or solved counts.
- **Personal progress**: solved/bookmark/activity state remains synchronisable as user-reported data. The progress API no longer accepts browser-provided XP, streak, or last-active-day updates.

### Data / backend
- Guest mode: localStorage for solved/bookmarks/activity/XP/streak and handoff payloads.
- Optional D1 + Pages Functions: accounts, sessions, profile/progress sync, submissions, classes/assignments, institutions, invites, plan requests, audit, settings.
- The first account can become `superadmin` only with the server-side `BOOTSTRAP_ADMIN_TOKEN`; the insert checks atomically that no superadmin already exists.

## Security boundaries
- No secrets in frontend.
- No arbitrary native code execution on Workers.
- User content rendered as text/escaped in JS.
- SSO endpoints are real only when provider env vars are configured.
- Payment links are shown only when configured; no fake checkout.
