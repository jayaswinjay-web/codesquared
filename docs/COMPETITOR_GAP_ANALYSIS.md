# Competitor gap analysis and P8 implementation (2026-12-22)

This note records a product-level comparison of CODE SQUARED with public
features of widely used coding-practice platforms, and what was implemented in
the P8 release. It is based on the public product/marketing pages fetched on
22 December 2026. Marketing pages can change and may omit features; this is a
practical gap analysis, not a complete teardown.

## Sources checked

- LeetCode — public problem set and product descriptions (leetcode.com; the
  public problem-set page returned 403 to automated fetch, so features were
  checked against the public product's well-known pages/positioning).
- HackerRank — SkillUp product page (hackerrank.com/products/skillup/) and
  practice/profile pages.
- CodeChef — home page and public plans/features (codechef.com): roadmaps,
  practice, contests, editorials, AI mentor, streak freezes, skill tests,
  certificates, institution dashboards.
- GeeksforGeeks — home page (geeksforgeeks.org): POTD, practice explorer,
  tutorials, core CS subjects, quizzes, interview corner, aptitude/puzzles.
- Exercism — home page (exercism.org): language tracks, exercises, in-browser
  editor, automated analysis, human mentoring, forum, GitHub syncer.
- Codewars — home page (codewars.com): kata library, ranks/honor, instant test
  feedback, solutions comparison, discussions, creating kata.

## What competitors commonly offer

| Capability | Seen on | CODE SQUARED before P8 | P8 status |
|---|---|---|---|
| Curated study plans / sheets / roadmaps | LeetCode, GeeksforGeeks, CodeChef | Lesson courses existed, but no curated problem sets | **Implemented**: 7 practice sheets over the 200 problems, per-sheet progress, sheet filtering, topic deep links |
| Per-problem notes | LeetCode-style practice tools | Local drafts only, no notes | **Implemented**: private notes per problem, saved locally and synced to the account |
| Submission history | LeetCode, HackerRank, CodeChef | API stored submissions; profile showed only a count | **Implemented**: per-problem submission panel and recent submissions table on Profile |
| Related problems and next/previous navigation | LeetCode | None | **Implemented**: static previous/next links and topic-related problems on every problem page |
| Cross-device learning progress | CodeChef, Exercism, LeetCode | Solved/bookmarks synced; lesson reads stayed in one browser | **Implemented**: lessons marked read sync to the account (and can be unmarked), `/learn` marks reads too |
| Progress dashboard / activity calendar | LeetCode, CodeChef | Basic stats, stale 6-track achievement list, lesson IDs shown as text | **Implemented**: 16-week activity calendar, real lesson titles/track progress, all 10 tracks counted |
| Interview preparation hub | GeeksforGeeks, HackerRank, LeetCode | Thin static cards and six sample questions | **Implemented**: topic practice links, practice-sheet links, 19 core CS questions with answers, practice routine |
| Playable quiz/game | GeeksforGeeks, CodeChef | Games page was mostly links | **Implemented**: 60-second Quiz sprint using the 400 lesson quiz questions, best score saved locally |
| Editorial / hints / video solutions | LeetCode, CodeChef, GeeksforGeeks | Not present | **Not faked**: would need quality-reviewed content for each problem; owner can commission editorials |
| AI mentor / AI hints | CodeChef | Not present | **Not faked**: requires an external AI provider, budget, privacy terms and data-handling decisions |
| Discussion forums / solution sharing | LeetCode, Codewars, Exercism | Community page links to GitHub/contact only | **Not added**: needs moderation, reporting, abuse limits and privacy rules before launch |
| Rated contests / ratings / prizes | LeetCode, CodeChef, HackerRank | Unrated weekly practice contest and daily challenge | **Unchanged**: README already states contests are unrated practice events; no rating claims invented |
| Company-tagged problem sets | LeetCode-style sites | None | **Not added**: would invent company associations not present in the data |
| Human mentoring / mock interviews | Exercism, GeeksforGeeks | Not present | **Not added**: requires staff/mentor operations |
| Certifications / hiring assessments / plagiarism detection | HackerRank, CodeChef | Staff-issued verifiable certificates only | **Unchanged**: certificates remain staff-issued, not accredited qualifications |
| Payments, checkout, email delivery | Many competitors | Request/review workflow; no online checkout | **Unchanged**: depends on owner payment/email credentials and business decisions |
| Problem support for more languages | LeetCode, HackerRank, Codewars | 19-language browser compiler; 200 problems support Python/Node.js plus C/C++/Java on selected problems | **Unchanged**: adding judge-backed problem languages needs execution-service and test-data verification |

## P8 implementation details

### Practice sheets

- `data/sheets.json` defines seven curated sheets: Start Here: First 30,
  Arrays Core, Strings Core, Math & Number Logic, Sorting/Searching & Hashing,
  Recursion & DP Focus, and Interview Warmup.
- `tools/validate-content.js` checks every sheet has a name, summary, at least
  five unique problem IDs, and only real problem IDs.
- `tools/build_static.py` renders the sheet cards into `/practice` and adds
  `data-sheets` to each problem row. `js/practice.js` filters by sheet and
  supports deep links for `sheet`, `topic`, `difficulty`, `status`, `q` and
  `lang`, shows solved counts from real progress, and merges account progress
  when signed in.

### Notes, submissions and lesson sync

- `migrations/0008_learning_progress.sql` adds `notes_json` and `lessons_json`
  to `progress`. `/api/progress` validates notes (`pNNN` keys, 4,000 characters
  max, 500 entries) and lessons (`lNN`/`lNNN` IDs, deduplicated, 400 max),
  merges notes additively with empty-string deletion, replaces the lesson list
  when supplied, and continues to ignore browser-supplied solved problems, XP,
  streaks and last-active dates.
- `/api/account/export` now includes `progress.notes` and `progress.lessons`.
- Problem pages have private notes (local save + account sync), a per-problem
  "My submissions" table from `GET /api/submissions`, related problems and
  previous/next navigation.
- Lesson pages and `/learn` merge account lesson progress, save reads and
  unmarks to `/api/progress`, and track pages show the corrected read count
  (the generated row IDs are `read-lNN`; the old `lesson-` prefix check showed
  zero reads and is fixed).

### Dashboard, Profile, Interview, Games

- Dashboard: 16-week activity calendar rendered from real `activity` data,
  real lesson titles and links, all 10 lesson tracks counted for the
  full-track achievement, and practice-sheet link.
- Profile: "Recent submissions" panel with problem title, verdict, language
  and tests passed; local stats include lessons read; local export/import
  includes lessons and notes.
- Interview Prep: topic-filtered practice links, curated sheet links, 19 core
  CS questions with expandable answers, and a practice routine. The page states
  plainly that the questions are study prompts, not real interview questions
  from any company.
- Games: playable 60-second Quiz sprint built from the lesson quiz bank. The
  question data stays behind the signed-in `/data/lessons.json` gate; guests
  see a sign-in prompt. Best score is stored only in the browser.

## P9 follow-up: all remaining competitor items except human mentoring (2026-12-22)

Owner instruction: implement every previously unbuilt competitor item except
human mentoring/mock interviews. Delivered:

- **Hints, editorials and AI-configurable mentor** — `data/editorials.json` has
  three progressive hints, an approach, steps and a verified Python reference
  solution for each of the 200 problems (all 200 Python starter solutions were
  validated against every configured test locally; 8 corrupted case-sensitive
  problem inputs/expected outputs were corrected to match their statements).
  Problem pages render `<details>` hints and an editorial; `videoUrl` is
  supported in the data model for owner-supplied video links. `POST /api/mentor`
  returns real AI replies when `AI_API_URL` + `AI_API_KEY` + `AI_MODEL` (or a
  Workers AI binding) are configured; otherwise it clearly runs in built-in
  guided-hints mode. No hidden tests or reference solutions are sent to AI
  providers. The AI path has not been live-tested because no provider
  credentials are configured in this deployment.
- **Per-problem discussions and solution sharing** — migration `0009` adds
  `problem_posts` and `problem_post_votes`; signed-in learners can post
  questions or shared solutions (with language and code), toggle helpful votes,
  and delete their own posts; superadmins can delete any post. Rate-limited
  20 posts/hour/user; all output is escaped. UI lives on each problem page.
- **Company-style interview sets** — four data-driven practice sets grouped by
  interview style (Product Company Style, Services Company Style, Startup
  Full-Stack Style, Fintech & Payments Style) in `data/sheets.json` and shown
  on `/practice` and `/interview`. They are explicitly labeled as practice
  sets curated by style, **not** verified questions from named companies; no
  company attribution was invented.
- **Rated weekly contests, ratings and digital badges** — migration `0010` adds
  `contest_attempts` and `contest_ratings`. `/api/contests/current` exposes the
  deterministic weekly set, standings and ratings; `/api/contests/start` gives
  one 45-minute attempt per week; `/api/contests/finish` finalizes. Scores come
  only from accepted judge submissions inside the attempt window. Practice
  rating starts at 1200 and changes by −15 to +45 depending on score share.
  Standings apply leaderboard privacy rules (opt-out and minors excluded). Top
  three finishers show Gold/Silver/Bronze digital badges. No cash prizes are
  promised. `/compete` and `/contests` were updated.
- **Hiring assessments and plagiarism detection** — migration `0011` adds
  `assessments` and `assessment_attempts`; `/assessments` (gated) lets staff
  (superadmin/org_admin/instructor) create timed 5–180 minute assessments of
  1–20 problems (superadmin may create open assessments; others are
  institution-scoped), lets learners take one attempt each, and computes scores
  only from accepted in-window submissions. One attempt per learner per
  assessment; pass score is 60% of max. Staff review results and run a staff-only
  integrity check using token-shingle Jaccard similarity (`functions/api/_integrity.js`)
  over accepted in-window submissions; pairs at ≥82% similarity are flagged for
  manual review (not proof of misconduct). Unit tests cover the similarity
  helper in `npm run test:integrity`.
- **Human mentoring / mock interviews** — excluded at the owner's instruction.
- **Video editorials** — not produced. The editorial data supports `videoUrl`
  and problem pages show an "Open video editorial" link when a URL is supplied,
  but no video files were generated or bundled; creating 200 videos requires
  content production and media budget.

## P10 moderation follow-up: community reports (2026-12-25)

The P9 discussions/solution sharing shipped without a learner reporting path.
This follow-up closes that moderation gap:

- **Migration `0012_discussion_reports.sql`** adds `problem_post_reports`
  (one row per reporter/post, unique constraint, status `open`/`dismissed`/
  `actioned`) with a snapshot of the post (problem id, kind, title, excerpt, author)
  so moderation history stays readable after a post is deleted.
- **Learner reporting** - each post written by another learner shows a **Report**
  button (hidden on your own posts). Reporting is signed-in only, cannot target
  your own post, is rate-limited to 20 reports/hour/user, rejects duplicate rows
  idempotently, and reopening a dismissed report sets it back to `open`. The
  discussions list now includes `reported: true/false` for the viewer, and the
  button reads **Reported** (disabled) after a report.
- **Superadmin moderation** - `GET/PATCH /api/admin/discussion-reports` lets only
  superadmins list reports (`open`/`dismissed`/`actioned`/all), see the reporter
  reason and post excerpt, **Dismiss** a report, or **Delete post** (which removes
  the post and marks all open reports for it `actioned`). Org admins and other
  roles receive 403. The admin console has a superadmin-only **Reports** tab with
  an open-report count badge; deleting any post closes its open reports too.
- **Audits** - `discussion.reported`, `discussion_report.dismissed`,
  `discussion_report.actioned` and superadmin `discussion.deleted` entries are
  recorded.
- **Tests** - `tests/e2e/p10-moderation.spec.js` covers API rules (own-post and
  guest rejection, dedupe/reopen, RBAC, dismiss, remove, snapshot persistence,
  audit), the problem-page report button (prompt, disabled Reported state,
  persistence after reload) and the admin Reports tab (list, delete post, post
  gone from the problem page). `seed-local.js` clears reports between runs.

## P11 reliability follow-up: live AI mentor and judge fallback (2026-12-25)

Two previously credential-bound items were completed without weakening the
server-side guarantees:

- **AI mentor enabled live through Workers AI** - `wrangler.toml` now declares
  the Workers AI binding `[ai] binding = "AI"` (`remote = true`). `POST /api/mentor`
  uses `@cf/qwen/qwen2.5-coder-32b-instruct` by default (overridable with
  `AI_MODEL`) and returns `mode: "ai"` replies; if the provider call fails it
  still falls back to built-in guided hints with an explicit notice. Only the
  problem statement, input/output format, constraints, editorial approach,
  learner question and learner-supplied code are sent; hidden tests and
  reference solution code are never included. The Privacy policy (last updated
  25 December 2026) discloses this processing, and the admin Settings deployment
  card shows the AI mentor as configured.
- **Judge fallback while public Judge0 is unavailable** - `functions/api/judge.js`
  already retried once; it now falls back server-side to Paiza's runner API via
  `functions/api/_judge-paiza.js` when every configured Judge0-compatible
  endpoint fails (5xx/429/network/timeout). The same server copy of the problem
  tests is executed and the same verdicts (accepted, wrong answer, compilation
  error, runtime error, time limit) are computed server-side; accepted verdicts
  still exclusively drive solves, XP, streaks and leaderboards. Languages map
  to Paiza's `python3`, `javascript` (Node), `c`, `cpp`, `java`, `csharp`.
  Opt out with `JUDGE_DISABLE_PAIZA=1`; private runner via `JUDGE_PAIZA_URL` /
  `JUDGE_PAIZA_API_KEY`. `tools/test-judge-fallback.mjs` (in `npm test`) covers
  success/compile/runtime/time-limit/upstream-failure/opt-out/custom-runner
  mappings with mocked fetch.
- **Remaining credential/content items** - Turnstile keys (Wrangler token lacks
  widget permission), payment links, email delivery, enterprise SSO secrets and
  video editorial production still require owner-side credentials/decisions.
  Human mentoring remains excluded at the owner's instruction.

## Verification

- `npm test` passes (protocol, content including sheets/editorials, integrity
  including similarity unit tests, build checks).
- `tests/e2e/p8-learning.spec.js` covers sheets, deep links, sheet progress,
  notes sync, submission history panels, lesson sync/unmark, API validation
  and server-authoritative progress, profile/dashboard rendering, interview
  Q&A, and the quiz game.
- `tests/e2e/p9-features.spec.js` covers hints/editorial/mentor, discussions
  and solution sharing (API + UI), company-style sets, rated contest API/UI and
  rating/one-attempt rule, assessments API/UI, integrity RBAC, and
  `/assessments` gating.
- Full Playwright run and live deployment checks are recorded in
  `CHANGELOG.md`.
