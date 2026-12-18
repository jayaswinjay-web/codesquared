# Code Squared (Code²) — Practice, Learn, Compete

Code² is a free coding platform for students: practice programming problems,
learn with structured paths, and compete with practice contests. The same
Code² compiler runs code in the browser — there is no installation, no paid
service, and nothing to build.

Everything runs on **Cloudflare Pages (free tier)**: static assets plus
optional Pages Functions and D1 (auth/progress sync). User code stays in the
browser unless you explicitly submit or share it.

Live site: **https://codesquared.pages.dev** (project `codesquared`).
Compiler-only site: **https://playgroundofcodesquared.pages.dev** (standalone
playground; language choice + editor/terminal/visual output only).

## Pages (clean URLs)

| Route | What |
|---|---|
| `/` | Landing page |
| `/practice` | Problem explorer (search, filters, difficulty/topic/status/language) |
| `/problem?id=p001` | Problem workspace: statement, starter code, sample tests, "Run in compiler" |
| `/learn` | Learning paths + lessons (120 lessons across 6 tracks, 20 each) |
| `/contests` | Contests (practice mode) |
| `/compete` | Compete (practice contests, daily challenge, leaderboard) |
| `/interview` | Interview prep |
| `/challenges` | Build challenges (React, Node.js, ...) |
| `/games` | Coding games |
| `/community` | Community (discussion space) |
| `/pricing` | Honest plan comparison and plan-request workflow |
| `/login` | Sign in / register (password + invite; SSO buttons shown when configured) |
| `/profile` | Profile, local stats, and optional D1 account sync |
| `/institution` | Student panel and teacher/organization console (role/plan dependent) |
| `/admin` | Platform / organization admin console (admin roles) |
| `/about`, `/privacy`, `/terms`, `/contact` | Static pages |

The main site embeds the same-origin compiler at `/playground` inside
problem/lesson/challenge/game workspaces. The standalone compiler lives at
`https://playgroundofcodesquared.pages.dev`.

## Languages & runtimes (all preserved)

| Tab | Engine | How it runs | First-run download |
|---|---|---|---|
| **JTS GO** | Built-in interpreter (`jts-lang.js`) | Transpiled to JS and executed in-page. Same syntax as the reference examples: `say`, `ask`, `for i of 1 to 6`, `func … end`, classes, `try/catch`, lists/dicts, `tensor`/`sigmoid`/`relu`/`mse` | none — instant |
| **Python** | [Pyodide](https://pyodide.org/) 0.27.2 | Real CPython compiled to WebAssembly (`runPythonAsync`) | ~10 MB from jsDelivr CDN, then browser-cached |
| **C** | [@live-codes/clang-wasm](https://www.npmjs.com/package/@live-codes/clang-wasm) 0.3.0 | Real Clang 22 compiling C (gnu23) to a WASM program, then running it | ~29 MB shared with C++ |
| **C++** | same Clang 22 toolchain | C++23 (gnu++23), full libc++, compile + link + run in-browser | shared with C |
| **Java** | [@live-codes/java-wasm](https://www.npmjs.com/package/@live-codes/java-wasm) 0.1.0 | OpenJDK `javac` (Java 25) → TeaVM → WasmGC, run in a Web Worker | ~8 MB from jsDelivr |
| **C#** | Built-in subset compiler + WinForms-style GUI shim | Console programs and a browser-rendered GUI (Form/Label/Button/TextBox); full .NET is not available |
| **Node.js** | Sandboxed iframe + built-in shims | `console`, `input()`, `fs`/`os`/`path`/`util`/`events`/`crypto`/`url`/`buffer`/`assert`/`readline` shims; native modules are not available |
| **React** | Sandboxed iframe preview | React component code runs in a sandboxed iframe; component libraries must be loaded by the user |

Runtimes are **lazy-loaded from the jsDelivr CDN on first use of each
language**, so a visitor who only writes JTS GO / Python never downloads
Clang or Pyodide.

Known runtime differences:

- Python: Pyodide 0.27.2; pip packages are limited to Pyodide-compatible wheels.
- C / C++: Clang WASM with wasi-libc; native/system includes are not available.
- Java: runs on a browser-hosted JVM (TeaVM); desktop features are not available.
- C#: browser subset (compiler and a WinForms-style GUI shim); full .NET is not available.
- Node.js: sandboxed iframe with built-in shims for os/fs/path/util/events/crypto/url/buffer/assert/readline; native modules are not available.
- React: sandboxed iframe preview; component libraries must be loaded by the user.
- JTS GO: our own language; other JS package ecosystems are not available.

## Practice

- `data/problems.json` — **200 real problems** (Beginner → Hard), each with
  statement, constraints, examples, sample tests, and starter code.
- `data/lessons.json` — **120 lessons** across 6 tracks (Python Basics, C,
  C++, Java, Data Structures, Algorithms — 20 lessons each).
- Practice explorer: search, filters (difficulty, topic, status, language).
- Problem pages: statement, examples, starter code per language, sample tests,
  "Run in compiler" (loads starter/edited code into the same-origin compiler via a handoff), "Mark solved", save/bookmark.
- JavaScript sample tests run in-browser on the problem page; for Python/C/C++/Java
  use the compiler and compare with the sample tests.
- Guest progress (solved, bookmarks, XP, streak, activity, submissions) is
  stored in `localStorage` (key: `code_squared_progress_v1`). These values are
  personal, user-reported learning signals—not verified contest results.

## Optional Cloudflare backend (D1 + Pages Functions)

When the free D1 database (`code2-db`) is bound via `wrangler.toml`, the
following are available:

- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, password/session management
- Progress/profile: `GET/POST /api/profile`, `GET/POST /api/progress`, `GET/POST /api/submissions`, `GET /api/leaderboard`
- Plans: `GET /api/plans`, `POST /api/plans/request`
- Institution/teacher/student: classes, join codes, rosters, assignments, member and overview endpoints under `/api/institution`, `/api/teacher`, `/api/student`
- Admin: users, institutions, invites, plan requests, audit, settings under `/api/admin`
- SSO (only when configured): Cloudflare Access (`/api/auth/sso/cloudflare`) and generic OIDC (`/api/auth/sso/oidc/*`)

The first platform administrator requires a server-side `BOOTSTRAP_ADMIN_TOKEN` secret configured in Cloudflare Pages; ordinary public registration cannot claim the superadmin role. See `docs/DEPLOYMENT.md`. The progress API does not accept browser-supplied XP, streak or last-active-day updates. Public leaderboard rankings are paused until a trusted server-side judge can verify submissions.

Auth uses PBKDF2-SHA256 password hashing (Web Crypto), hashed session tokens,
HttpOnly `code2_session` cookies, per-session CSRF tokens, same-origin checks,
rate limits, login lockout, and audit logs. Guest mode still works without the
backend.

## Plans (honest)

- **Single User**: free; individual practice/learning/compiler and cloud sync.
- **Institution**: quoted at $4/student/month; teacher tools (classes/rosters/assignments) and org management.
- **Enterprise**: custom; SSO options and higher limits.

Billing is a request/contact workflow in this deployment. No fake payment flow
is shown. Payment links are shown only when `STRIPE_LINK_INSTITUTION` /
`STRIPE_LINK_ENTERPRISE` are configured.

## Honest limitations

This is a working product foundation, not a full commercial LMS/judge. Shipped:
200 original problems with sample tests and verified Python starters, 120
lessons (20 per track across Python Basics, C, C++, Java, Data Structures,
Algorithms), browser compiler (8 languages), and a D1-backed auth/admin/class
workflow when configured.

Not implemented as real/verified systems: hidden server-side judging (sample
tests only; JavaScript runs them in-browser, other languages run via the
compiler), live contests, payments, email delivery, anti-cheat/proctoring,
global ratings, public competitive leaderboard rankings (paused until trusted
judging exists), OAuth social login, or guaranteed SSO availability without
real provider configuration.

"Run any code instantly in your browser" is real for the listed languages
within browser/WASM sandbox limits (see Runtime notes above).

## Docs

- `docs/CLOUDFLARE_FREE_TIER.md` — free-tier limits and constraints
- `docs/ARCHITECTURE.md` — architecture and judging model
- `docs/SECURITY.md` — security notes
- `docs/DATABASE_SCHEMA.md` — D1 schema
- `docs/DEVELOPMENT_ROADMAP.md` — phased next steps
- `docs/TESTING.md`, `docs/DEPLOYMENT.md`, `docs/CHANGELOG.md`,
  `docs/API_DOCUMENTATION.md`

## Deploy to Cloudflare Pages (free plan)

### Option A — drag & drop

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
2. Name the project, drop the folder (or zip it), deploy.

### Option B — Wrangler CLI

```bash
# main site
npx wrangler pages deploy . --project-name=codesquared --branch=main --commit-dirty=true

# standalone compiler site (deploy from playground-site/)
npx wrangler pages deploy playground-site --project-name=playgroundofcodesquared --branch=main --commit-dirty=true
```

### D1 migration

Apply migrations before using auth/admin features:

```bash
npx wrangler d1 execute code2-db --remote --file=migrations/0001_init.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0002_enterprise_auth.sql
```

## Local checks

```bash
node --check app.js js/site.js js/auth.js js/practice.js js/problem.js js/admin.js js/institution.js
python -m json.tool data/problems.json
python -m json.tool data/lessons.json
python F:\vhtemp\opencode\final_check.py
```
