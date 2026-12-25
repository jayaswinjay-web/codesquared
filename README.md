# CODE SQUARED — Practice, Learn, Compete

CODE SQUARED is a coding practice and learning platform for students: practice
programming problems, learn with complete tutorial courses, and compete in
practice contests. The CODE SQUARED compiler runs code in the browser — no
installation and nothing to build.

The site runs as static assets with serverless functions for accounts, progress,
verified judging and LMS workflows. Browser playground code stays in the browser
unless you explicitly submit it for verification.

Live site: **https://codesquared.pages.dev** (project `codesquared`).
Compiler-only site: **https://playgroundofcodesquared.pages.dev** (standalone
playground; language choice + editor/terminal/visual output only).

## Pages (clean URLs)

| Route | What |
|---|---|
| `/` | Landing page |
| `/practice` | Problem explorer (search, filters, difficulty/topic/status/language) |
| `/problem?id=p001` | Problem workspace: statement, starter code, tests, "Submit solution" |
| `/learn` | Full tutorial courses (200 lessons across 10 tracks, 20 each) |
| `/contests` | Weekly rated practice contest info |
| `/compete` | Daily challenge, rated weekly contest (45-minute attempt, practice rating, standings), leaderboard |
| `/interview` | Interview prep, topic links, practice sheets, company-style sets and core CS Q&A |
| `/challenges` | Build challenges (React, Node.js, ...) |
| `/games` | Coding games including the quiz sprint |
| `/community` | Community support channels |
| `/assessments` | Timed coding assessments (learner attempts; staff create/review/integrity checks) |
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
| **Go** | [WASM-OJ](https://www.npmjs.com/package/@wasm-oj/browser) toolchain | Real Go 1.26.5 compiler + wasip1 stdlib as WebAssembly (Wasmer), run in Workers | ~29 MB archive, served by the toolchain SW and cached |
| **Rust** | WASM-OJ toolchain | Real rustc 1.91.1-dev + wasm32-wasip1 stdlib + wasm-ld as WebAssembly | ~74 MB archive (unpkg), served by the toolchain SW |
| **TypeScript** | WASM-OJ toolchain | TypeScript-Go 7.0.2 compiler wasm, output run on QuickJS-ng 0.15.1 | ~7 MB |
| **PHP** | [php-wasm](https://www.npmjs.com/package/php-wasm) 0.2.0 | Real PHP 8.4 compiled to WebAssembly in a module worker; `fgets(STDIN)` fed by replay | ~13 MB Wasm from jsDelivr |
| **Kotlin** | Kotlin K2 compiler WebAssembly image | Real Kotlin compiler (GraalVM Web Image), program on Kotlin/Wasm. Stdlib has no stdin (`readln` unsupported) | ~75 MB from the upstream GitHub Pages |
| **R** | [webR](https://www.npmjs.com/package/webr) 0.6.1 | Real R compiled to WebAssembly; needs Chrome/Edge 137+ | ~12 MB R.wasm + runtime |
| **Scala** | [scala3-on-wasm](https://github.com/univalence-xyz/scala3-on-wasm) browser IDE | Real Scala 3 compiler as WebAssembly + Scala.js linker; `StdIn.readLine` is interactive | ~62 MB (compiler image, jars, runtime IR) |
| **SQL** | [sql.js](https://www.npmjs.com/package/sql.js) 1.17.0 | Real SQLite compiled to WebAssembly | ~1 MB |
| **Oracle DB** | SQLite + Oracle-dialect translator | **Not real Oracle.** Oracle SQL is translated to SQLite; unsupported features are reported | shared with SQL |
| **AngularJS** | AngularJS 1.8.3 (jsDelivr) | Runs in a sandboxed iframe, rendered in Visual output | ~180 KB |
| **PyPy3** | **Fallback: CPython (Pyodide)** | No verified PyPy3 WebAssembly build exists yet (pypyjs is PyPy 2.7 asm.js, unmaintained). Programs run on the real CPython/Pyodide runtime, clearly labeled | same as Python |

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

- `data/problems.json` ? **200 real problems** (Beginner ? Expert), each with
  statement, constraints, examples, tests, and starter code.
- `data/lessons.json` ? **200 full lessons** across 10 tracks (Python Basics, C,
  C++, Java, Data Structures, Algorithms, C#, Node.js, React, JTS GO ? 20 lessons each) with objectives, syntax, runnable examples, expected output, exercises and quizzes.
- Practice explorer: search, filters (difficulty, topic, status, language),
  curated practice sheets and company-style interview sets (`data/sheets.json`)
  with solved progress, and topic/sheet deep links.
- Problem pages: statement, examples, starter code per language, tests,
  "Load in compiler" (same-origin compiler via handoff), "Submit solution"
  (server-side verification via `/api/judge`), save/bookmark, three progressive
  hints and an editorial with a verified Python reference solution for every
  problem (`data/editorials.json`), a guided mentor (AI-backed through the
  Workers AI binding `AI` declared in `wrangler.toml`, or an OpenAI-compatible
  `AI_API_URL`/`AI_API_KEY`/`AI_MODEL` provider, with built-in guided hints as
  fallback), per-problem discussions and shared solutions with helpful votes
  and learner reports moderated from the superadmin Reports tab, private notes
  synced to the account, previous/next and related problems, and the learner's
  submission history for that problem.
- Profile: recent submissions table (problem, verdict, language, tests passed)
  and account stats; dashboard shows an activity calendar, real lesson titles
  and achievements across all 10 lesson tracks.
- Games: playable 60-second Quiz sprint built from the lesson quiz bank;
  Interview Prep lists topic practice links, practice sheets, company-style
  sets and core CS questions with answers.
- Assessments: staff create timed coding assessments (5–180 minutes, 1–20
  problems, open or institution-scoped); learners get one attempt per
  assessment and scores come from accepted in-window submissions. Staff review
  results and run a staff-only similarity-based integrity check over accepted
  submissions. `/assessments` is gated.
- Weekly contest: one 45-minute attempt per week on a deterministic five-problem
  set; accepted in-window submissions determine score, a practice rating
  (starts 1200, delta −15 to +45) and standings; top three earn digital Gold,
  Silver and Bronze badges. No cash prizes.
- `/api/judge` runs source against the server copy of every test case through an
  isolated execution service (configurable with `JUDGE_API_URL` / optional
  `JUDGE_API_KEY`; optional `JUDGE_FALLBACK_URL`; last-resort server-side Paiza
  runner fallback when Judge0 endpoints fail, opt out with
  `JUDGE_DISABLE_PAIZA=1`), returns per-test results, records submissions, and
  only an accepted verdict updates solved problems, XP, streaks and leaderboard ranks.
- On-device drafts and UI preferences live in `localStorage` (key:
  `code_squared_progress_v1`); verified account progress is server-authoritative.

## Backend APIs (Pages Functions + D1)

With the D1 database (`code2-db`) bound via `wrangler.toml`, the following are
available:

- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, password/session management
- Progress/profile: `GET/POST /api/profile`, `GET/POST /api/progress` (solved/bookmarks/activity plus personal notes and lesson reads), `GET/POST /api/submissions`, `GET /api/leaderboard`
- Plans: `GET /api/plans`, `POST /api/plans/request`
- Institution/teacher/student: classes, join codes, rosters, assignments, member and overview endpoints under `/api/institution`, `/api/teacher`, `/api/student`
- Admin: users, institutions, invites, plan requests, audit, settings under `/api/admin`
- Verified judging: `POST /api/judge` executes submissions against server test cases via a Judge0-compatible service (`JUDGE_API_URL`, optional `JUDGE_API_KEY`, optional fallback `JUDGE_FALLBACK_URL` / `JUDGE_FALLBACK_API_KEY`), with a server-side Paiza runner fallback when Judge0 is unavailable (`JUDGE_DISABLE_PAIZA=1` opts out).
- Mentor: `POST /api/mentor` (Workers AI binding `AI` or configured `AI_API_URL` provider, with guided-hints fallback; rate-limited).
- Discussions: `GET/POST /api/discussions`, `POST/DELETE /api/discussions/:id` (vote / delete; solution sharing and helpful votes), `POST /api/discussions/report`, and superadmin `GET/PATCH /api/admin/discussion-reports`.
- Rated weekly contest: `GET /api/contests/current`, `POST /api/contests/start`, `POST /api/contests/finish`.
- Assessments: `GET/POST /api/assessments`, `GET/DELETE /api/assessments/:id`, `POST /api/assessments/:id/start`, `POST /api/assessments/:id/finish`, `GET /api/assessments/:id/integrity` (staff-only similarity check).
- Batches, awards, staff-issued verifiable certificates and student award views under `/api/batches`, `/api/admin/awards*`, `/api/admin/certificates*`, `/api/student/awards`, `/api/certificates/verify`.
- SSO (only when configured): Cloudflare Access (`/api/auth/sso/cloudflare`), generic OIDC (`/api/auth/sso/oidc/*`) and Firebase Google/email sign-in.

The first platform administrator requires a server-side `BOOTSTRAP_ADMIN_TOKEN` secret configured in Cloudflare Pages; ordinary public registration cannot claim the superadmin role. See `docs/DEPLOYMENT.md`. The progress API does not accept browser-supplied solves, XP, streak or last-active-day updates; those come only from accepted `/api/judge` verdicts. Leaderboard rankings use accepted judge verdicts and the stored server XP/streak.

Auth uses PBKDF2-SHA256 password hashing (Web Crypto), hashed session tokens,
HttpOnly `code2_session` cookies, per-session CSRF tokens, same-origin checks,
rate limits, login lockout, and audit logs. Learning, practice, problem and data routes require a signed-in session.

## Plans

Plans and pricing copy are sourced from `data/plans.json` and rendered into
`pricing.html` by `tools/build_pricing.py`: Free, Single User, Student (India),
Institution (100 and 300 tiers), and Enterprise.

Billing is a request/contact workflow in this deployment. No online checkout
or automatic billing is presented as active.

## Current scope

Shipped: 200 original problems with server-side test verification, 200 full
lessons across 10 courses (Python Basics, C, C++, Java, Data Structures,
Algorithms, C#, Node.js, React, JTS GO), 200 sets of hints and editorials with
verified Python reference solutions, a guided/AI-configurable mentor,
per-problem discussions and shared solutions, browser compiler (19 languages),
curated practice sheets and company-style interview sets, synced private notes
and lesson progress, submission history on problems and profile, an activity
dashboard, interview prep Q&A, a quiz sprint game, a server-rated weekly
practice contest with ratings and digital top-3 badges, timed assessments with
staff results and similarity-based integrity checks, D1-backed
auth/admin/class/batch workflows, awards, staff-issued verifiable certificates,
interactive lesson quizzes and verified leaderboard rankings.

Weekly contests are rated practice events with digital badges and no cash
prizes. Payments, email delivery, proctoring/accredited certification and human
mentoring remain unclaimed/not implemented. AI mentor replies require an
external provider key (guided hints work without one); video editorial URLs are
supported in `data/editorials.json` (`videoUrl`) but no video files are bundled.

## Docs

- `docs/CLOUDFLARE_FREE_TIER.md` — plan limits and constraints
- `docs/ARCHITECTURE.md` — architecture and judging model
- `docs/COMPETITOR_GAP_ANALYSIS.md` — competitor comparison, P8 learning-loop features and P9 follow-up
- `docs/SECURITY.md` — CSP, headers, cookies, sandboxing and rate limits
- `docs/SEO.md` — canonical decisions, Open Graph/Twitter images, sitemap lastmod and `/learn/jts` review
- `docs/STUDENT_VERIFICATION.md` — Student (India) ID verification workflow and 30-day retention (no email attachments)
- `docs/DATABASE_SCHEMA.md` — D1 schema
- `docs/DEVELOPMENT_ROADMAP.md` — phased next steps
- `docs/TESTING.md`, `docs/DEPLOYMENT.md`, `docs/CHANGELOG.md`,
  `docs/API_DOCUMENTATION.md`; root `CHANGELOG.md` has audit-ID release notes and open decisions

## Deployment

Cloudflare Pages `wrangler pages deploy` does not honor `.assetsignore`; it
only ignores a small hard-coded list. Never deploy the repository root. Build
clean staging directories first (see `docs/DEPLOYMENT.md`):

```bash
python -X utf8 tools/build_deploy.py
```

### Option A ? Wrangler CLI

```bash
# main site (run from the repo root so functions/ and wrangler.toml are used)
npx wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=true

# standalone compiler (static-only: cwd must be dist/deploy-playground so main-site functions/ are not bundled)
cd dist/deploy-playground
npx wrangler pages deploy . --project-name=playgroundofcodesquared --branch=main --commit-dirty=true
```

Equivalent npm scripts from the repo root: `npm run deploy` and
`npm run deploy:playground` (both rebuild the staging directories first).

### Option B ? drag & drop

1. Run `python -X utf8 tools/build_deploy.py`.
2. Go to [dash.cloudflare.com](https://dash.cloudflare.com) ? **Workers & Pages** ? **Create** ? **Pages** ? **Upload assets**.
3. Name the project and upload only the matching staging folder: `dist/deploy-main` for `codesquared` or `dist/deploy-playground` for `playgroundofcodesquared`. Never upload the repository root.

### D1 migration

Apply migrations before using auth/admin features:

```bash
npx wrangler d1 execute code2-db --remote --file=migrations/0001_init.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0002_enterprise_auth.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0003_batches_awards.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0004_judge.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0005_privacy_and_deletion.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0006_contact_requests.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0007_student_verification.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0008_learning_progress.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0009_discussions.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0010_rated_contests.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0011_assessments.sql
npx wrangler d1 execute code2-db --remote --file=migrations/0012_discussion_reports.sql
```

## Local checks

```bash
npm test
npx playwright test                 # starts local Pages dev servers + seeds D1
python -X utf8 tools/build_home.py --check
python -X utf8 tools/build_static.py --check
python -X utf8 tools/build_lessons.py --check
python -X utf8 tools/build_pricing.py --check
```

See `docs/TESTING.md` for local D1 migration commands, seeded accounts, Playwright projects and axe/screenshot coverage. Release notes by audit ID are in the root `CHANGELOG.md`; screenshots are in `docs/screenshots/`.
