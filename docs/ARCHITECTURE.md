# Architecture

## Static-first (Cloudflare Pages)

CODE SQUARED is a static web application hosted on Cloudflare Pages with Pages
Functions for authenticated APIs. The compiler runtime is preserved as
`app.js`/`jts-lang.js`/workers and used by:

- Main-site playground page: `playground.html` (same-origin, also used for problem/lesson/challenge/game embeds)
- Standalone compiler site: `playground-site/` deployed as `playgroundofcodesquared.pages.dev`

### Frontend
- Static HTML pages: landing, practice/problem, learn courses, contests/compete/interview/challenges/games, pricing, login/register, profile, institution, admin, batches, awards.
- Shared styles: `styles.css` (compiler), `landing.css`, `css/site.css`, `css/enterprise.css`.
- Shared client JS: `js/site.js`, `js/auth.js`, `js/practice.js`, `js/problem.js`, `js/problem-static.js`, `js/profile.js`, `js/login.js`, `js/pricing.js`, `js/admin.js`, `js/institution.js`, `js/batches.js`, `js/awards.js`, `js/compete.js`, `js/lessons.js`.
- Content: static JSON under `data/` (`problems.json`, `lessons.json`, `languages.json`, `plans.json`).

### Learning content
- 10 courses (Python Basics, C, C++, Java, Data Structures, Algorithms, C#, Node.js, React, JTS GO) × 20 lessons.
- Each lesson is a prerendered static page under `learn/<track>/lesson-N.html` containing objectives, concept sections, syntax, a runnable example with expected output, two exercises with hints/solutions, key takeaways, common mistakes and a two-question interactive quiz.
- Every lesson page embeds the same-origin compiler and runs examples in the browser; lesson/track routes are protected by `functions/learn/_middleware.js` and check the session server-side.

### Execution
- Browser-side execution uses WebAssembly/JS runtimes for the playground languages.
- Python: Pyodide (CDN, cached).
- C/C++: Clang WASM toolchains (CDN, cached).
- Java: browser-hosted JVM runtime (TeaVM).
- C#: built-in browser subset interpreter (console programs, arrays, lists, classes, exceptions).
- Node.js/React/JTS GO: browser sandboxes and built-in runtimes.
- No browser runtime decides whether a practice solution is accepted.

### Verified judging model
- **Practice verification**: `POST /api/judge` requires a signed-in session, loads the server copy of the problem tests from `data/problems.json`, executes the source against every test through a Judge0-compatible service (`JUDGE_API_URL`, default `https://ce.judge0.com`; optional `JUDGE_API_KEY`; optional fallback `JUDGE_FALLBACK_URL` / `JUDGE_FALLBACK_API_KEY`), records per-test results and a submission row.
- **Progress authority**: only an accepted verdict updates solved problems, XP, streak, `last_active_day` and activity in D1. `POST /api/progress` accepts bookmarks/activity merge only and ignores browser-reported solves/XP/streak.
- **Leaderboard**: rankings are computed from server-side verified progress and accepted submission counts; public visibility is controlled by settings.
- **Submission records**: `submissions.js` records attempts; clients cannot mark submissions solved or accepted.

### Data / backend
- D1 schema migrations `0001`–`0004`: users/sessions/institutions/classes/assignments/plan requests/audit/settings, batches/awards/certificates, submissions/verdicts.
- Auth uses PBKDF2-SHA256 password hashing (100,000 iterations, the WebCrypto runtime limit), hashed session tokens, HttpOnly `code2_session` cookies, per-session CSRF tokens, same-origin checks, rate limits, login lockout and audit logs.
- The first account can become `superadmin` only with the server-side `BOOTSTRAP_ADMIN_TOKEN`; the conditional insert is race-safe and the token is removed after bootstrap.
- Firebase Auth (Google/email) token exchange is supported when configured; generic OIDC and Cloudflare Access SSO endpoints activate only when their environment variables are present.
- Batches, award definitions/issuance/revocation and certificate issuance/verification enforce role checks in `functions/api/_enterprise.js`.

## Security boundaries
- No secrets in frontend source.
- No arbitrary native code execution on Workers; code runs in the external verification service or browser sandboxes.
- User content rendered as text/escaped in JS.
- SSO endpoints return explicit "not configured" errors when env vars are absent.
- Payment links are shown only when configured; otherwise billing is a request/review workflow with no fake checkout.
- Turnstile bot verification is enforced on auth endpoints only when both site and secret keys are configured.
