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

## Verification

- `npm test` passes (protocol, content including sheets, integrity, build
  checks).
- `tests/e2e/p8-learning.spec.js` covers sheets, deep links, sheet progress,
  notes sync, submission history panels, lesson sync/unmark, API validation
  and server-authoritative progress, profile/dashboard rendering, interview
  Q&A, and the quiz game.
- Full Playwright run and live deployment checks are recorded in
  `CHANGELOG.md`.
