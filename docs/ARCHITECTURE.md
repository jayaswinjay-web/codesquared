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
- Content: static JSON under `data/` (`problems.json`, `lessons.json`, `tracks.json`, `languages.json`, `plans.json`).

### Two origins: main site and standalone playground

The platform runs on two separate origins that do not share cookies, sessions or progress:

- **Main site** (`codesquared.pages.dev`): landing, accounts, lessons, practice,
  contests, leaderboards, cohorts, awards and admin panels. Lessons, practice
  problems, protected data files and account pages are gated by server-side
  session middleware and API authorization checks.
- **Standalone playground** (`playgroundofcodesquared.pages.dev`): the
  language picker, editor, terminal and visual output. It has its own origin
  and does not read the main-site session cookie. Drafts and local progress
  saved there stay in that browser.

What guests can do without an account: open the standalone playground (and the
same-origin `/playground` embeds used by public pages), run code in the
browser, and read public pages such as pricing, about, privacy, terms, contact,
leaderboards (when public) and the contest/community overview pages. The
compiler works without an account.

What requires a free account: lessons (`/learn*`), practice problems
(`/practice*`, `/problem*`) and their JSON datasets, verified submissions
through `POST /api/judge`, synced progress, XP, streaks, leaderboards tied to
accepted verdicts, cohorts/classes, awards and certificates. Signing in on the
main site does not sign you in on the standalone playground, and progress does
not automatically carry across origins. If shared sign-in or synced drafts
across the playground origin are wanted later, the clean fix is a same-site
subdomain plus a shared server-side session (or an OIDC broker); until then the
UI and docs state this boundary explicitly.

### Learning content
- 10 courses (Python Basics, C, C++, Java, Data Structures, Algorithms, C#, Node.js, React, JTS GO) × 20 lessons, defined in `data/tracks.json` + `data/lessons.json`.
- Each lesson is a prerendered static page under `learn/<track>/lesson-N.html` containing objectives, concept sections, syntax, a runnable example with expected output, two exercises with hints/solutions, key takeaways, common mistakes and a two-question interactive quiz.
- Every lesson page embeds the same-origin compiler and runs examples in the browser; lesson/track routes are protected by `functions/learn/_middleware.js` and check the session server-side.
- Lesson progress: marking a lesson read (or unmarking it) saves locally and syncs the lesson ID list to the signed-in account via `/api/progress`; track pages, `/learn` and the dashboard merge account lesson reads. Practice sheets (`data/sheets.json`) provide curated problem sets with solved-progress counts, and problem pages add private notes (local + account sync), previous/next and related problems, and the learner's own submission history.

### Execution
- Browser-side execution uses WebAssembly/JS runtimes for the playground languages.
- Python: Pyodide (CDN, cached).
- C/C++: Clang WASM toolchains (CDN, cached).
- Java: browser-hosted JVM runtime (TeaVM).
- C#: built-in browser subset interpreter (console programs, arrays, lists, classes, exceptions).
- Node.js/React/JTS GO: browser sandboxes and built-in runtimes.
- No browser runtime decides whether a practice solution is accepted.

### Verified judging model
- **Practice verification**: `POST /api/judge` requires a signed-in session, loads the server copy of the problem tests from `data/problems.json`, executes the source against every test through a Judge0-compatible service (`JUDGE_API_URL`, default `https://ce.judge0.com`; optional `JUDGE_API_KEY`; optional fallback `JUDGE_FALLBACK_URL` / `JUDGE_FALLBACK_API_KEY`). If all configured Judge0 endpoints fail (5xx/429/network), it falls back server-side to Paiza's runner API (`functions/api/_judge-paiza.js`; opt out with `JUDGE_DISABLE_PAIZA=1`), computes the same verdict shape, records per-test results and a submission row.
- **Rated weekly contest**: `GET /api/contests/current` returns the deterministic weekly 5-problem set and standings. `POST /api/contests/start` creates one 45-minute attempt per signed-in learner per week; `POST /api/contests/finish` finalizes. Scores come only from accepted judge submissions whose server timestamps fall inside the attempt window; ratings start at 1200 with a -15 to +45 delta (floor 800).
- **Assessments**: staff roles create timed assessments (open for superadmin or institution-scoped). Learners get one attempt per assessment; scores come from accepted judge submissions inside the attempt window. Staff results and a staff-only token-shingle similarity check (`functions/api/_integrity.js`) support review; similarity flags need human review and are not proof of misconduct.
- **Mentor and discussions**: `POST /api/mentor` gives built-in guided hints derived from editorial notes, or calls the configured AI provider — the Workers AI binding `AI` declared in `wrangler.toml` (default model `@cf/qwen/qwen2.5-coder-32b-instruct`), or `AI_API_URL`/`AI_API_KEY`/`AI_MODEL`. `GET/POST /api/discussions` and `POST/DELETE /api/discussions/:id` back per-problem discussion/solution posts and helpful votes; `POST /api/discussions/report` plus superadmin `/api/admin/discussion-reports` and the admin **Reports** tab back moderation; no hidden test data or reference solution code is sent to AI providers.
- **Progress authority**: only an accepted verdict updates solved problems, XP, streak, `last_active_day` and activity in D1. `POST /api/progress` accepts bookmarks/activity merge only and ignores browser-reported solves/XP/streak.
- **Leaderboard**: rankings are computed from server-side verified progress and accepted submission counts; public visibility is controlled by settings, learners can opt out from their profile, and learners marked as under 18 are always excluded. Rows contain only username, display name, XP, streak, solved count and institution name.
- **Account deletion**: `GET /api/account/delete` previews taught classes, impacted students and assignments plus eligible same-institution transfer candidates. A teacher's account deletion requires either a validated ownership transfer (`transferTo`, preserving the class and assignments) or an explicit `acknowledgeImpact: true`; otherwise the API returns 409 with the impact summary.
- **Submission records**: `submissions.js` records attempts; clients cannot mark submissions solved or accepted.

### Data / backend
- D1 schema migrations `0001`–`0011`: users/sessions/institutions/classes/assignments/plan requests/audit/settings, batches/awards/certificates, submissions/verdicts, profile leaderboard privacy flags, contact-form messages (`contact_requests`), Student (India) verification (`0007`, private `STUDENT_IDS` KV binding; see `docs/STUDENT_VERIFICATION.md`), learning progress (`0008`: private notes and lesson-read list on `progress`), discussions and votes (`0009`), rated contest attempts/ratings (`0010`), and assessments/attempts (`0011`).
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
