# CODE SQUARED audit changelog

Scope: main site (`codesquared.pages.dev`) and standalone compiler
(`playgroundofcodesquared.pages.dev`, including `/editor`).

Commits (`main`, pushed to GitHub; latest live main deployment
`be05d157-b018-4b78-a744-c1d795a4163a` on 2026-12-26):

- **P0** — `e3dc935` language routing, loading/error states, pricing requests, anchors, E2E harness.
- **P1** — `391cc4d` data-driven counts, auth gating, safe redirects, privacy and deletion controls.
- **P2** — `505de20` pricing copy, spelling, brand, language labels, legal placeholders and run-together text.
- **P3** — `afcbd3d` editor states/share/download, SEO metadata, accessibility, security headers/CSP, docs, screenshots.
- **P4** — `db0d508` server-backed contact form (`POST /api/contact`, migration `0006`), superadmin Messages inbox, contact rate limit/honeypot/optional Turnstile, personal Gmail removed from public pages.
- **P5** — `160acdc` clean Pages deployment staging (`tools/build_deploy.py`), deployment hygiene tests, docs/scripts; removed ineffective `.assetsignore`; applied remote migrations `0005`/`0006`; deployed clean main/standalone builds.
- **P6** — `5bb0ca8` root middleware returns plain 404 `Cache-Control: no-store` for repository-only paths (guards future deploys and bypasses stale edge-cached legacy assets); live verification; deleted superseded deployments.
- **P7** — `7753fec` crawlable `/editor/<key>/` pages for all 19 languages and implemented Student (India) verification with private `STUDENT_IDS` KV storage, manual admin review, audits and 30-day purge.
- **Owner details** — `b221a36` legal/contact placeholders replaced with the owner's published entity, registered address, company email, phone and support hours; last-updated dates set to 21 December 2026; refund terms remain unpublished.
- **Demo accounts** — `a71a3ea` recorded the owner's D1 decision (current prices unchanged) and live demo accounts/institutions.
- **Post-audit fixes** — `19a976e` public problem-preview endpoint for signed-out home/Compete visitors and Windows-safe E2E seeding.
- **Refund policy** — `6f6bdc1` published the owner-approved refund, cancellation and renewal policy in Terms (section 6; last updated 22 December 2026).
- **P8 learning-loop parity** — `2f57967` practice sheets, synced notes and lesson progress (migration `0008`), submission history, activity calendar, interview Q&A hub, quiz sprint game and competitor gap analysis.
- **P9 competitor parity (no human mentoring)** - `6af08f8` hints/editorials (200, verified Python reference solutions), guided mentor with optional AI provider, problem discussions/solution sharing, 4 company-style practice sets, rated weekly practice contest (45 min, one attempt/week, 1200 rating, digital top-3 badges), timed assessments with staff results and similarity-based integrity review (manual-review signal), `/assessments` gating, migrations `0009`-`0011`, and P9 tests/docs.
- **Firebase Google sign-in fix** - `cee99ff` CSP allows `https://apis.google.com` plus the Firebase auth domain and Google accounts in `frame-src`/`connect-src`; `/login` and `/register` use `Cross-Origin-Opener-Policy: same-origin-allow-popups` and `Cross-Origin-Embedder-Policy: unsafe-none` (middleware + `toolchain-sw.js`) while other pages keep `same-origin`/`credentialless` isolation.
- **SSO D1 binding fix and regression guards** - `30e3314` fixed `provisionSsoUser` in `functions/api/_jwt.js` (`INSERT INTO users` had 8 `?` placeholders with 7 bound values, causing `D1_ERROR: Wrong number of parameter bindings for SQL query` when a new Google/Firebase user was provisioned; `status` now uses its schema default `'active'`). Added `tools/test_sql_bindings.mjs` (checks all 288 literal `.prepare(...).bind(...)` calls) and `tools/test-sso-provision.mjs` (fake-D1 binding-count and new/existing SSO account tests) to `npm test`. Fixed corrupted `?` separators in `js/admin.js` plan/message/verification labels.

- **Live UI audit fixes** - `38ff187` fixed `/student` loading `dashboard.js` (null `#statSolved` page error) and the `#studentProgress` nowrap horizontal overflow; fixed `/learn` "Run in compiler" losing the iframe's early `ready` message by pinging/waiting on `CSCompilerBridge`; added the missing `/css/site.css` link to the generated `pricing.html` via `tools/build_pricing.py` (cards, container and plan-request form were unstyled/unhittable) and lightened the comparison-table `.no` text to `#93a1b5` so it passes WCAG contrast on the restored panel background; added one bounded retry for transient upstream 5xx/429/timeouts in `functions/api/judge.js`.
- **Lesson/track UI audit fixes** - `c41b67c`, `34a0919`, `18e4abe`, `ff4d1d5` fixed generated lesson/track pages: added missing `/css/site.css`, `/css/enterprise.css`, `/css/app-shell.css` and `data-section="learn"` plus app-shell script on lesson pages (site nav, `.container`, `.card`, pills, buttons and the track page app shell were unstyled; the track page app shell rendered as an unstyled 1280px block); removed inline `main` padding overrides; added skip link + `#main`; changed the lesson duration pill from the track's `8-10 hours` to the lesson's `15 min`; rendered quiz option/explanation backticks as inline `<code>` safely; fixed 37 lesson strings where backticks were used as apostrophes (possessives/contractions such as Kadane's, Python's, don't and object's) and normalized graph-lesson spelling to American neighbor/neighbors/neighboring; constrained mobile lesson grid columns (`minmax(0,1fr)` + `min-width:0`) so the 375px layout viewport no longer expanded to 476px; made scrollable code blocks keyboard-focusable (`tabindex="0"`, aria-labels) fixing mobile axe `scrollable-region-focusable`; let long `#lessonStatus` messages wrap; simplified Run example to load code once and run from the `loaded` event; `de754db` also fixed the problem-page notes sync race where a slow initial `/api/progress` fetch could repopulate/overwrite notes edited or cleared during loading (p8 notes test now passes 5/5 repeats).
- **Lesson UI follow-up** - `7fe1779`, `1c20d4e`, `f2d440a`, `23ad843` fixed the embedded compiler and lesson presentation: `/playground?embed=1` (and any iframe embed) previously rendered the full playground topbar inside the 640px/301px lesson iframe (175px tall on desktop, 285px on mobile), pushing the editor/output off-screen. Added an early `is-embed` mode in `playground.html` + `styles.css`: 45px compact topbar (status + Run/Stop only, hidden brand/lang tabs/examples/share/download/package controls and unused sr-only labels), editor/output side-by-side at ≥600px and stacked below with both fully visible inside a 620px iframe; applies to lessons, Learn, problems, games and challenges while full `/playground` is unchanged. Lesson pages: card-style hero header matching track pages, lesson code preloaded into the compiler (frame hidden until the lesson's own code loads so the default demo never flashes), lesson compiler min-height 620px, lesson/track layout stacks at ≤1100px (small laptops/tablets). Live verified desktop 1280/laptop 1024/mobile 375: outer `scrollWidth == innerWidth`, lesson header card styled, iframe topbar 45px, output visible at y85 (desktop) / y397 (mobile), Run example exit 0 with exact expected output, axe 0 violations; full `/playground` remains non-embed with brand/153px topbar. `de754db` notes sync race fix confirmed 5/5 repeated Playwright runs.
- **Scroll, shared CSS and mobile viewport fixes** - `f0ed3e2` scoped the playground's `@media (min-width:981px) { body { height:100dvh; overflow:hidden } }` rule in `styles.css` to `body.playground-body` (added to `playground.html`) so lesson, track, pricing, dashboard, account, certificate, student and subscription pages scroll normally again on desktop; `cd64421` added the missing `/css/site.css` + `/css/enterprise.css` links to account/certificate/dashboard/student/subscription, `/css/app-shell.css` to student-verification (its sidebar shell was rendering unstyled inline), and `/css/enterprise.css` to assessments, plus `.container { min-width:0; width:100% }` and wrapping `.status` in `css/site.css`; `e1cf258` fixed the mobile layout viewport expanding to 722/431/446px on pricing/subscription/student-verification; `46291b6` restored horizontal container padding on generated pricing (`padding-top`/`padding-bottom` only via `tools/build_pricing.py`).
- **P11 live AI mentor and judge fallback** - `9d64174` declared the Workers AI binding `[ai] binding = "AI"` (`remote = true`) in `wrangler.toml` and switched the mentor default model to `@cf/qwen/qwen2.5-coder-32b-instruct`, so `POST /api/mentor` returns real `mode: "ai"` replies live (with guided-hints fallback and an explicit notice if the provider fails); added `functions/api/_judge-paiza.js` + `tools/test-judge-fallback.mjs` so `/api/judge` falls back server-side to Paiza's runner API when all configured Judge0 endpoints fail (same server test copy and verdicts; `JUDGE_DISABLE_PAIZA=1` opts out, private runner via `JUDGE_PAIZA_URL`/`JUDGE_PAIZA_API_KEY`); exposed AI mentor configured status in the admin deployment card; Privacy policy updated (last updated 25 December 2026) to disclose Workers AI mentor processing; docs and tests updated.
- **P10 community reporting and moderation** - `db1ac3b` added a learner **Report** button on other learners' problem posts (`POST /api/discussions/report`, own-post/guest rejection, 20 reports/hour/user, idempotent re-report/reopen, `reported` flag in the discussions list), migration `0012_discussion_reports.sql` (report table with post snapshot), superadmin-only `GET/PATCH /api/admin/discussion-reports` (dismiss or delete post; closes all open reports; audits), a superadmin **Reports** tab with an open count badge in the admin console, `tests/e2e/p10-moderation.spec.js`, `seed-local.js` cleanup, and API/schema/gap docs.
- **Unified sidebar, dashboard, practice and quiz fixes** - `8825b93` extended the app shell/sidebar to every product page (generated `practice.html` and all 200 problem pages, `/problem`, `/assessments`, `/interview`, `/contests`, `/challenges`, `/games`, `/community`), rebuilt the sidebar with grouped links and inline icons (Learn & practice, Explore, My progress, Staff, Account, Tools), working active states for every section including Certificates, the Interview prep link pointing to `/interview` (legacy `/practice?tab=interview` redirects), proper HTML escaping, a skip-to-content link, visible external-tab marker/sr-only text, compact spacing so a student sidebar fits a 900px viewport, and a scrollable mobile drawer with `visibility` hiding, focus move on open, Escape/scrim close, body scroll lock and focus return; admin console grid columns now use `minmax(0,1fr)`/`min-width:0` so `/admin` no longer expands the 375px layout viewport (426px org admin / 819px superadmin). Practice: active-sheet mode hides the 11-card sheet browser so `/practice?sheet=start-here` shows the sheet banner, filters and 30 problems immediately; mobile toolbar search is full-width with two selects per row (search was 46px wide); sheet buttons use small sizing; copy updated; `/student` hero copy no longer tells signed-in learners to sign in. Problem statements/hints/editorials render backticked tokens as inline `<code>` instead of literal backticks. Dashboard/activity: page visits no longer count as activity or increment the day streak; activity is recorded on real actions (solves, submissions, compiler opens, lesson reads, quiz completion), matching the calendar's empty-state copy. Quiz sprint: result wording is now "Quiz complete. You scored X out of Y." / "Best score so far: X." and offers a printable **Quiz Sprint certificate** (name, date, score, personal practice record note, Print/save as PDF with print-only layout; last certificate can be reopened from the ready screen). Embedded playground shows the active language chip at ≥560px (restoring the p0 embed language test while keeping the 45px compact bar). Tests: `p8-learning.spec.js` quiz test now asserts the normal wording and certificate; `p0-links`, `p1-auth`, `p1-content`, `p1-roles`, `visual`, `p8`, `p9`, and desktop/mobile `a11y` all pass locally (21 + 34 + 12 + 5 passes across targeted runs), `npm test` passes.

- **Second UI audit pass (tabs, mobile cards, controls, topbar)** - `c3f0d38` rebuilt the Practice workspace into three accessible tabs with keyboard arrow/Home/End support: **All problems** (default; filters, count, 30-row paginated list with "Show 30 more" and "Showing X of Y"), **Practice sheets (7)** and **Company-style sets (4)**; `/practice?view=sheets` and `?sheet=` deep links work and the dashboard "Browse practice sheets" link now opens the sheets tab. Practice and Leaderboard tables became stacked cards at ≤720px (no horizontal scrolling; first row now 347px wide, title/status/topics/difficulty/languages grouped), toolbar search is full width on mobile with two selects per row, and the practice notice copy was shortened. Public pages (`/about`, `/contact`, `/privacy`, `/terms`, `/login`, `/register`, `/404`) got a cleaner 8-link topbar with a mobile Menu dropdown (Escape closes, focus moves, aria-expanded/controls), replacing the 113px desktop / 265px mobile wrapping link wall; the topbar `.brand-line-1`/`.brand-lockup` styles were missing so the logo text rendered as plain 16px regular text (now 19px bold). Added the missing `.grid-2` layout rule (account/awards/batches/community two-column cards previously stacked full width) and collapsed it on mobile. Fixed unstyled form controls: `.field input` now covers typeless, URL and other text-like inputs (Profile GitHub/Website URL fields, Batches batch name/code and all typeless `.field` inputs were 21px native grey boxes), problem-page language `<select>` is styled like other selects, admin console status selects (Plan requests, Messages, Student IDs) are styled, and assessment picker checkboxes use a 16px accent style. Fixed `/assessments` student empty-state ("Staff can create one below" shown to learners with staff section hidden → now "Check back later or ask your instructor."), quiz sprint now shows a "Loading quiz questions…" state while signed-in and a Try again message instead of hanging if lessons fail to load, login/register auth title is a real `<h1>`, sidebar navigation scrolls inside itself with the user/Sign out footer always visible (student drawer last link reachable, footer never pushed off-screen), "Marketing home" renamed "Home", and a student opening `/institution` highlights My learning. Tests: p8 practice test now covers tabs/pager; `npm test` passes; 55 desktop Playwright tests (a11y, p0-links, p1-auth/content/roles, p8, p9, visual) and 5 mobile tests (a11y, visual) pass; screenshots refreshed.

## Second UI audit pass (2026-12-26)

- Live verified after deploy `be05d157-b018-4b78-a744-c1d795a4163a` (commit `c3f0d38`): `/practice` desktop shows tabs at top with toolbar at y=322 (was y=1840), 30 of 200 problems and Show 30 more → 60 of 200; `/practice?sheet=start-here` shows the sheet banner plus 30-row list at y=475 (desktop) / y=801 (mobile); mobile rows are 347px cards (`display:grid`, areas title/status/topics/difficulty/langs) with table scrollWidth 347 = viewport 375, toolbar search 347px and selects 170px; mobile sheets tab shows cards at 347px. `/practice/p001` language select is 40px dark themed; `/profile` URL inputs are 40px dark themed; `/batches` name/code inputs 40px; `/account` grid-2 resolves to two 486px columns; `/assessments` shows the corrected student empty-state message with the staff section hidden.
- `/leaderboard` desktop wrap 988px / table 986px (no horizontal scroll) and mobile empty-state/card layout fits 347px; local test data with ranked rows rendered as 347px grid cards. Sidebar at 1024x700 keeps brand + nav + Sign out footer all inside the viewport with the nav scrolling internally; mobile drawer footer in view, nav scrollable, last link (`Home`) reachable. `/about` brand is 19px/700, topbar is 61px desktop with inline nav (visible from 1280px) and 56px mobile with Menu dropdown (11 links, 486px panel, Escape closes). Live axe scans of `/practice?view=sheets`, mobile `/practice?sheet=start-here`, and desktop/mobile `/about` return 0 violations; live checks produced 0 console/page errors. Remote D1 cleanup restored 0 extra sessions/audits (sessions 7, audits today 3 genuine owner `auth.sso_login` rows); superseded deployment `70196fcb-d734-4a6b-9f70-e93cc104608a` deleted, leaving only `be05d157-...` for `codesquared`. Standalone playground production unchanged (`9f34160c-bacc-4bdd-9ddd-ab325b77f2c8`).

## Sidebar, dashboard, practice and quiz audit (2026-12-26)

- Sidebar: live browser check of every sidebar destination as `demo_single` (18 links) and `demo_admin` (21 links) at 1280x900, 1024x768 and 375x812, plus guest public product pages (`/interview`, `/contests`, `/challenges`, `/games`, `/community`, `/compete`, `/leaderboard`): all responses HTTP 200, zero console/page errors, active highlight matches the page, desktop sidebar sticky 248px (fits 900px for students; scrolls internally for staff), mobile drawer opens to x=0 (258x812), scrolls to the last link, closes on Escape/scrim and restores focus, all pages `scrollWidth == innerWidth` (375 mobile), axe 0 violations on `/practice`, `/games`, `/assessments`, `/interview` live and all key routes in local desktop/mobile a11y suites.
- Practice and problems: `/practice?sheet=start-here` now shows the sheet banner at y=266/y=470 with the 30-row table at y=423/y=750 (desktop/mobile) instead of below 11 sheet cards; mobile search input 347px wide and four selects 170px each in two rows; `/practice/p001` statement renders as `<code class="inline">Hello, CODE SQUARED!</code>`; 200 generated problem pages and `practice.html` rebuilt via `tools/build_static.py` with `--check` clean.
- Dashboard: fresh `demo_single` shows 0 solved / 0 XP / 0-day streak and "No recorded activity yet…" after visiting pages; real actions still record activity and solve/streak updates remain server-verified via `/api/judge`; daily challenge Open → `/practice/p173` (today's deterministic problem), and all dashboard and sidebar links resolve 200.
- Quiz sprint: live `/games` run as `demo_single` ends with "Quiz complete. You scored 0 out of 2. Best score so far: 0." and "View certificate" opens the printable Quiz Sprint certificate named "Demo Single Student" dated 26 December 2026; print media hides the rest of the page and shows only the certificate.
- Clean main deploy: `python -X utf8 tools/build_deploy.py --target main` then `wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=false` (commit `8825b93`) -> live main deployment `70196fcb-d734-4a6b-9f70-e93cc104608a` (`https://70196fcb.codesquared.pages.dev`); superseded deployment `650e6cf2-b5d7-4edd-a928-5b68a621b312` deleted. Standalone playground production unchanged (`9f34160c-bacc-4bdd-9ddd-ab325b77f2c8`). Remote D1 cleaned after live checks: 0 non-owner sessions created since 2026-12-25 remain, 0 non-SSO audit rows remain, audit logs today = 3 genuine owner `auth.sso_login` rows.

## Live UI audit and fixes (2026-12-25)

- Full live UI sweep of both sites in guest, learner (`demo_single`, `demo_student`, `demo_normal`), teacher (`demo_teacher`), organization admin (`demo_admin`, `demo_enterprise`) and temporary-superadmin sessions at 1280x900 and 375x812; evidence in `F:\vhtemp\opencode\ui-shots\` and `F:\vhtemp\opencode\ui-issues.md` (audit workspace, not deployed).
- Fixed bugs: `/student` page error + horizontal overflow; `/learn` compiler bridge ready-race stuck on "Loading ..."; `/pricing` missing base stylesheet causing unstyled cards and an unclickable plan-request form; transient Judge0 5xx/timeouts now retried once.
- Verified working live: all 33 routes x roles (0 console/page errors, 0 broken images, 0 overflow after fixes; only benign prefetch `ERR_ABORTED`), 311 internal links, auth/demo logins/gating/registration validation, all 19 playground language defaults plus share/download/stop, practice filters/sheets/bookmarks/notes/hints/editorial/mentor/discussion post+vote+delete, learn lesson/mark-read/quiz/compiler run, dashboard, profile export/sessions/validation, account prefs, class create-edit-regenerate-roster-assignment-delete, assessments start/finish/results, admin console tabs including invitations/plan requests/messages/audit/settings, batches/awards/certificates issue+verify+revoke validation, P7 Student (India) upload link → PNG upload → approve → purge live flow, rated weekly contest start/finish and quiz sprint, contact validation/prefill/inbox, mobile app-shell drawer open/scrim close.
- Upstream outage during audit: public `https://ce.judge0.com/submissions` returned HTTP 502 with `retry_after: 60` for the whole audit window (`/about` remained 200); the app surfaces a clean 503 message ("Verification service is temporarily unavailable.") and attempts one retry. `JUDGE_FALLBACK_URL` remains unset. AI mentor keys still unset (guided-hints fallback verified); Turnstile/payment/email/enterprise SSO remain unconfigured.
- Remote D1 test data cleaned and seeds restored: all test classes/assignments, batch, award definition/award/certificate, assessments/attempts, `p001` test posts and votes, contact request, plan requests, student verification/tokens, `demo_single` contest attempt/rating, `demo_single` membership in Demo Institution / Demo Python Class (restored standalone `institution_id NULL`), and `demo_single` notes/lessons/activity reset. Temporary superadmin sessions and HeadlessChrome test sessions deleted; test audit rows removed while keeping the three genuine owner `auth.sso_login` rows. Owner sessions, linked Google account, seeded invites and demo accounts remain.
- Clean main deploy: `python -X utf8 tools/build_deploy.py --target main` then `wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=false` -> live main deployment `57982502-8e60-4c8b-8e16-ced74ffab093` (`https://57982502.codesquared.pages.dev`, branch `main`, commit `fc8f17a`); superseded deployments `afd7fd2d-7c60-4b4d-9e26-b0edde96c7f3` and `0fe3a777-b748-4d73-b40e-bcbf94cb7bb9` deleted. Post-deploy live checks (`live-check.py` + browser verification) passed: login COOP/COEP/CSP, home isolation, guest gating, metadata-only preview, admin labels, repo-only 404, invalid Firebase token cleanly rejected; `/pricing` 200 with `site.css` and styled cards/selectable plan form; `/student` 0 page errors and no overflow; `/learn` compiler run reaches exit 0; Judge0 upstream outage still returns clean 503 after one retry. Standalone playground production remains deployment `9f34160c-bacc-4bdd-9ddd-ab325b77f2c8` (`7753fec`).

## P10 community reporting and moderation (2026-12-25)

- Remote D1 `code2-db` migration `0012_discussion_reports.sql` applied (33 tables; `problem_post_reports` with indexes on status/created_at and post_id).
- Clean main deploy: `python -X utf8 tools/build_deploy.py --target main` then `wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=false` -> live main deployment `8ed13c67-47c9-4a59-8b02-be14576bb699` (`https://8ed13c67.codesquared.pages.dev`, branch `main`, commit `db1ac3b`); superseded deployment `57982502-8e60-4c8b-8e16-ced74ffab093` deleted. Standalone playground production remains deployment `9f34160c-bacc-4bdd-9ddd-ab325b77f2c8` (`7753fec`).
- Live verification (2026-12-25): `demo_student` created a post on `p030`; `demo_single` opened `/practice/p030`, saw **Report** (not shown on own posts), confirmed the prompt with reason "Live spam check", saw **Reported** disabled + "Reported to moderators.", and still saw **Reported** after reload. A temporary-superadmin session opened `/admin#reports`, saw the Reports tab and count badge `1`, the report card with problem link, excerpt, author `@demo_student`, reporter `@demo_single` and reason; clicking **Delete post** confirmed, showed "Reported post deleted and report closed.", the report disappeared from the open list, the post count on the problem page became 0, and the Actioned filter showed the retained snapshot with "Post already deleted". Temporary superadmin session, HeadlessChrome sessions, test post/report rows and test audit rows were deleted afterwards; owner sessions, three genuine `auth.sso_login` rows and demo account baselines remain.
- Tests: `npm test` passes (protocol, content, integrity, 299 literal SQL queries + SSO provisioning, all build `--check`); `p10-moderation.spec.js` 2 passed (API rules + problem-page report UI + admin Reports tab delete); `p9-features.spec.js` 9 passed; `a11y.spec.js` desktop+mobile 8 passed with 0 axe violations.

## P11 live AI mentor and judge fallback (2026-12-25)

- **AI mentor** (`POST /api/mentor`): Workers AI binding deployed on the main Pages project; live request as `demo_normal` returned `200` in 1.5s with `mode: "ai"` and an AI-generated reply (notice null). The default model is `@cf/qwen/qwen2.5-coder-32b-instruct` (overridable via `AI_MODEL`); `@cf/meta/llama-3.1-8b-instruct` no longer works because the mapped model was deprecated on 2026-05-30, which was caught during preview testing. If the binding is unavailable or errors, the endpoint returns the guided-hints fallback with the existing explicit notice. Admin Settings deployment card reports `AI coding mentor: Configured`. The privacy policy now discloses that mentor questions, problem statements and learner-supplied code are processed by Cloudflare Workers AI.
- **Judge fallback**: `ce.judge0.com/submissions` remained HTTP 502 throughout the 2026-12-25 audit window; a live submission as `demo_normal` for `p001` Python (`print("Hello, CODE SQUARED!")`) returned `200` in 3.8s with `verdict: "accepted"`, `passedTests: 1/1`, `runtimeMs: 10` and a progress update through the server-side Paiza fallback (`functions/api/_judge-paiza.js`). The test submission, `demo_normal` progress reset, test audit rows and test session were removed afterwards (submissions count 6, sessions 7, audit_today 3 genuine `auth.sso_login`, owner Google session preserved).
- Deploy: `python -X utf8 tools/build_deploy.py --target main` then `wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=false` -> live main deployment `92c14860-c923-46b4-b2bd-cd026917bd23` (`https://92c14860.codesquared.pages.dev`, branch `main`, commit `9d64174`). Superseded deployment `8ed13c67-47c9-4a59-8b02-be14576bb699` and four temporary `ai-test` preview deployments (`02bf87e8-bb8d-47a7-8efe-c847929fd5b6`, `0908891f-1120-4121-a746-887a35d83824`, `e5b02711-f687-4a75-ba00-b4b33b4204f6`, `e9f933a9-0f4e-494e-87ac-9b6e34c014b1`) deleted. Standalone playground production remains deployment `9f34160c-bacc-4bdd-9ddd-ab325b77f2c8` (`7753fec`).
- Tests: `npm test` passes, now including `test:judge` (`tools/test-judge-fallback.mjs`: success/JavaScript mapping, compile error, runtime error, time limit, upstream 503, unsupported language, opt-out, custom runner/API key) alongside 299 SQL binding checks; full Playwright suite rerun after P11: **136 passed / 1 failed** where the single failure was a transient local `net::ERR_ABORTED` navigating to `/login` (`p1-auth.spec.js:141`); the isolated rerun of that test passed, and the mentor test (accepting either guided or AI mode and asserting a non-empty reply) passed (137-test suite, desktop 132 / mobile 5).

## Lesson and track UI audit (2026-12-25)

- Audited `/learn/python-basics/lesson-1` and the shared generator (`tools/build_lessons.py`, 200 lessons + 10 track pages) live at 1280x900 and 375x812, guest/signed-in, with and without JavaScript.
- **Root layout bugs found and fixed**: lesson/track pages loaded only `styles.css` + `landing.css`, missing `site.css` (topbar, `.container`, `.card`, `.pill`, buttons), `enterprise.css` (ghost buttons, eyebrow/focus) and `app-shell.css`; the track template also loaded `app-shell.js` without `app-shell.css` or `data-section="learn"`, replacing `#site-nav` with a raw unstyled full-width app shell. All generated pages now load the CSS in order, use the app shell (`data-section="learn"`) consistently with `/learn`, and carry a skip link + `id="main"`. Inline `style="padding:20px 0 40px"` / `26px 0 40px` zeroed the horizontal container padding; removed. `site.css` variables also restore the IBM Plex Sans body font and panel/border tokens.
- **Lesson-1 UI details**: header pill now `15 min` (was the track-wide `8-10 hours`); quiz options with code render `<code>`; quiz explanation feedback renders inline code instead of raw backticks; exercise/syntax/example/output `<pre>` blocks have `tabindex="0"` + aria-labels; `#lessonStatus` wraps on mobile; noscript copy now says lesson text works without JavaScript (compiler, quiz and progress need JS); Run example loads the code once and runs from the child `loaded` event.
- **Content cleanup**: replaced 37 backtick-as-apostrophe strings in `data/lessons.json` with proper apostrophes (including the u's/v's/x's quiz options and endpoints' lists), and normalized graph-lesson spelling to American neighbor/neighbors/neighboring; regenerated all 200 lesson pages and 10 track pages. Static audit over all 200 + 10 pages: 0 problems (CSS links, app-shell, skip link, h1 count, SEO tags, scripts, quiz backticks, links resolved).
- **Live verification (post-fix)**: desktop `/learn/python-basics/lesson-1` has sidebar 248px, content 1032px, main 988px, lesson section 686px, aside card 280px styled `rgb(29,35,48)`; mobile `innerWidth`/`scrollWidth` both 375, section/card 347px, iframe 301px (previously layout viewport expanded to 476px with 462px cards). 19 unique internal links all 200; TOC targets exist; quiz wrong/correct feedback with code; exercises open; Run example reaches `Finished (exit 0)` with exact expected output on desktop and mobile (and on all 10 track lesson-1 examples — React renders in Visual output as designed); mark read → server progress `["l01"]` → track page `1 of 20 lessons marked read` + 1 read row; unmark → `0 of 20` + `[]`; axe-core 0 violations desktop+mobile on lesson-1 and representative tracks/lessons; all 200 lesson URLs return 200 with required assets; no-JS renders 3,347 chars of content with 24px container padding; 30 track/lesson-1/lesson-20 routes scanned desktop+mobile with no overflow/shell/h1/CSS issues; guest lesson URL 302 to `/login?next=...`.
- Follow-up UI pass (2026-12-26): fixed the embedded compiler layout (see commit bullet above), gave `.lesson-head` a card/hero surface, preloaded lesson code with a hidden-until-loaded iframe reveal, and moved the single-column lesson breakpoint to 1100px. Re-verified live at 1280x900, 1024x768 and 375x812: no overflow, header card `rgb(29,35,48)` 988/732/347px wide, embed iframe topbar 45px, editor/output visible, Run example `Finished (exit 0)` → `Hello, Ada! You are 21 years old.`, axe 0 violations; full `/playground` unchanged.
- Tests: `npm test` passes (build `--check` regenerated pages clean); targeted local Playwright `p1-auth`, `p1-content`, `p3-editor`, `p8-learning`: 37 passed + the previously flaky notes-sync test failed once in batch, then passed **5/5** repeat runs after the `de754db` race fix.
- Deploy: latest live main deployment `b7091930-413f-4fe7-93cd-78c8febdde8a` (`https://b7091930.codesquared.pages.dev`, branch `main`, commit `23ad843`); superseded deployments `138c000a-46a0-4eaa-ba11-4132dc9a7791`, `1d881ff3-fcdc-40f5-aee3-9e2f5002bd79`, `fcbaf32b-1b5b-495d-8bf5-fcb293edabfb`, `765fb77b-e66f-4acd-b373-ae8c3980e672` (plus earlier `e967ff1d-7d67-4ff1-9722-bf80a30c96ee`, `1026e06e-b91b-4ad1-bd15-d1e32732d05b`, `25d7fcf9-87d3-4ff9-bda0-6609ddcbfd17`, `5a196a7d-2ac2-4d3f-b67f-7842a4384734`, `92c14860-c923-46b4-b2bd-cd026917bd23`) deleted. Remote D1 test sessions/audit rows cleaned again (sessions 7, audits 3 genuine `auth.sso_login`, `demo_single` progress empty).

## Scroll, shared CSS and mobile viewport fixes (2026-12-26)

- **Scrolling restored**: `styles.css` (shared with the playground) set `body { height:100dvh; overflow:hidden }` at ≥981px, which locked wheel/page scrolling on lesson, track, pricing, dashboard, account, certificate, student and subscription pages. The rule now targets only `body.playground-body`; full `/playground` keeps its fixed-viewport editor.
- Wheel-scroll verification (`ui-scroll-test.mjs`) at 1280x900, 1024x768 and 375x812: lesson-1 `scrollY 0→700`, track, pricing, dashboard and account pages all scroll (`body overflowY: visible`); full playground remains fixed (`overflowY: hidden`, `scrollY 0` on desktop/laptop).
- **Missing CSS restored**: account, certificate, dashboard, student and subscription were missing `site.css` + `enterprise.css` (unstyled cards/forms/alerts); student-verification was missing `app-shell.css` (unstyled inline sidebar); assessments was missing `enterprise.css` alerts. All load site.css/enterprise.css/app-shell.css as appropriate. Verified live: cards styled `rgb(29,35,48)` with 20px padding, sidebar 248px sticky on desktop / fixed drawer at x=-255 + topbar on mobile, mobile drawer opens to x=0; axe 0 violations on all seven fixed pages + pricing/assessments at 1280 and 375.
- **Mobile layout viewport fixed**: pricing, subscription and student-verification expanded the layout viewport beyond 375px (`innerWidth` 722/431/446) due to flex-auto margins and long nowrap status text. `site.css` now sets `.container { width:100%; min-width:0 }` and wrapping `.status`; a 33-route mobile scan at 375x812 now reports every route at `innerWidth=375`, `scrollWidth=375` (no hidden expanded viewports).
- **Pricing padding**: generated `pricing.html` used `style="padding:26px 0 40px"`, zeroing the container's horizontal padding (cards flush to viewport edges at 1280px); now `padding-top:26px;padding-bottom:40px` in `tools/build_pricing.py` → computed padding `26px 24px 40px` desktop / `26px 16px 40px` mobile; mobile pricing scrolls (scrollY 0→700, innerHeight 812).
- Deploy: latest live main deployment `650e6cf2-b5d7-4edd-a928-5b68a621b312` (`https://650e6cf2.codesquared.pages.dev`, branch `main`, commit `46291b6`); superseded deployments `b7091930-413f-4fe7-93cd-78c8febdde8a`, `e3fca8d4-523e-4e2e-b005-5300c68a8055`, `5e002cbf-2a33-43cb-93ae-3a13824635c5`, `8c6ca24b-9901-40df-b99a-33c1eb1ffa0e` deleted. Remote D1 test sessions/audit rows cleaned (sessions 7, audits 3 genuine `auth.sso_login`). `npm test` passes.

## Automated verification

- `npm test`: protocol, content (200 problems / 200 lessons / 11 sheets / 200 editorials), integrity (including similarity unit tests), judge Paiza fallback tests (`tools/test-judge-fallback.mjs`), SQL binding/SSO provisioning regression tests (299 literal queries) and build `--check` scripts pass.
- Post-UI-audit Playwright: full run **133 passed / 2 failed**; the mobile axe scan caught low contrast (4.16:1) on pricing's comparison `.no` cells after restoring `site.css` panel backgrounds (fixed to `#93a1b5`), and one notes-sync test flaked on a stale GET (passed on isolated rerun). Targeted rerun of `a11y.spec.js` + `p8-learning.spec.js` on desktop and mobile: **16 passed / 0 failed**.
- Playwright: **137 tests** - `desktop` (1280x900) **132 passed**, `mobile` (375x812 CSS viewport) **5 passed**; 0 failures. Full suite rerun on 2026-12-25 after P10 moderation and the UI audit fixes: **137 passed / 0 failed** (6.2m). After P11, full rerun: **136 passed / 1 failed** (transient `net::ERR_ABORTED` on local `/login` navigation in `p1-auth.spec.js:141`); isolated rerun of that test **passed**.
- Axe-core (`a11y.spec.js`): **0 violations** across public (including `/contact`), learner, staff/admin (including admin Messages tab) and playground page templates at both 1280 and 375 widths (WCAG 2 A/AA + 2.1 A/AA tags, same-origin embedded compiler iframes included).
- Responsive check (`visual.spec.js`): no horizontal overflow on captured pages at 1280 or 375.
- Screenshots: 24 PNGs in `docs/screenshots/` (`desktop-*` 1280×900; `mobile-*` rendered at 375 CSS px viewport, Pixel 5 DPR 2.75 → 1031×2233 px), including contact page desktop/mobile.
- Deployment hygiene (`p4-deploy.spec.js`): staging checks pass; repository-only paths return 404 `no-store` on the local main server via middleware and 404 on the standalone static server; live post-deploy checks confirmed repository-only paths return 404 on the main origin and `/api/*` returns 404 on the standalone compiler origin.

## P9 (competitor parity, no human mentoring) - live

- Migrations applied to remote D1 (`code2-db`): `0009_discussions.sql`, `0010_rated_contests.sql`, `0011_assessments.sql`.
- Clean main deploy: `python -X utf8 tools/build_deploy.py --target main` then `wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=true`.
- Live main deployment: `3e41f4aa-216e-4bc3-81b8-7601a2001867` (`https://3e41f4aa.codesquared.pages.dev`, branch `main`, commit `6af08f8`), superseded by `29be48be-2b2f-422c-98b4-ae60a3752ddd` (commit `cee99ff`, Firebase sign-in fix), then by `0fe3a777-b748-4d73-b40e-bcbf94cb7bb9` (`https://0fe3a777.codesquared.pages.dev`, branch `main`, commit `30e3314`, SQL binding fix). Superseded deployments `18e645d4-50b4-4dc5-a9bb-7fbcd9611d9d`, `3e41f4aa-216e-4bc3-81b8-7601a2001867`, `29be48be-2b2f-422c-98b4-ae60a3752ddd` and `3d495fd6-9f79-403a-aea9-3a81d3adb053` deleted.
- Live checks (authenticated demo accounts, sessions cleaned up): problem page includes hints/editorial/mentor/discussion UI and `problem-extras.js`; `/data/editorials.json` returns 200 editorials; `POST /api/mentor` returns guided mode reply; `GET /api/discussions` returns posts array; `/api/contests/current` returns 5-problem weekly contest; contest start/finish recorded a practice rating update for `demo_normal` (1200 -> 1185, one attempt/week), then the temporary attempt/rating rows were removed to restore the demo baseline; staff assessment create/start/finish/results/integrity verified with same-institution demo accounts and temp assessment deleted; integrity RBAC denied for student.
- Live gating checks: guest `/data/problems.json` returns 401 `no-store`; guest `/assessments` redirects to login.
- Firebase sign-in fix live check: `/login` returns `Cross-Origin-Opener-Policy: same-origin-allow-popups` / `Cross-Origin-Embedder-Policy: unsafe-none` (home keeps `same-origin` / `credentialless`); CSP includes `https://apis.google.com`, the Firebase auth domain and Google accounts; clicking Google opens the Google account chooser (`https://accounts.google.com/...`, "Sign in to continue to codesquared-auth.firebaseapp.com") with no CSP violations or `auth/internal-error`. Email/password Firebase form returns `auth/invalid-credential` for wrong test credentials. Full Google OAuth was completed on 2026-12-25 with the owner's Google account (including Google 2-Step Verification): `/api/auth/firebase/token` returned 200, `/profile` rendered the signed-in account, and remote D1 created an active `student` user with a linked `firebase` identity (the `provisionSsoUser` insert path that previously raised `D1_ERROR`). Temporary test sessions were deleted; the linked account remains for future Google sign-in.
- Not configured/live-tested: AI mentor provider keys (`AI_API_URL`/`AI_API_KEY`/`AI_MODEL` or Workers AI binding) - mentor falls back to built-in guided hints; video editorials (`videoUrl` supported, no videos bundled); Turnstile/Judge0 fallback/SSO/payment/email credentials remain owner-side.
- Post-deploy live checks on `0fe3a777` (2026-12-25): `/login` COOP/COEP and Firebase CSP headers intact; home keeps `same-origin`/`credentialless`; guest `/data/problems.json` 401 `no-store` and `/assessments` 302 to `/login`; `/api/preview/problems` returns 200 metadata-only; `/js/admin.js` serves corrected labels; repository-only paths 404; invalid Firebase token returns 401 `Sign-in could not be verified` (no D1 binding error).

## P0 (broken)

- **A1 — fixed (`p0-links.spec.js`)**: audited every literal `?lang=` URL against the 19-language registry in `data/languages.json`, fixed the C++ editor link (`lang=cpp&only=1`), and browser-tested every language link plus relative embed URLs: selected tab, file name and language match. Added unique accessible names and validated anchors whose text names a language.
- **A2 — fixed (`p0-loading.spec.js`)**: homepage problem preview and leaderboard now render server-side skeletons (no JS required), enforce a 6s timeout, show explicit error/empty states and a working Retry button; tests cover failure, slow/timeout, empty and noscript cases.
- **A3 — verified and fixed in P0 (`p0-editor-lang.spec.js`)**: `/editor?lang=` selects the matching language tab, filename/extension, toolbar and runtime badge, hides Python-only packages for other languages, and falls back to documented default **JTS GO** with a text-safe visible notice for missing/invalid values. P3 additionally added `aria-current`, runtime names and headings (E2–E8).
- **A4 — fixed in P4**: contact page now has a validated, server-backed form (`POST /api/contact`) with `?plan=` prefill (single user, student India, institution, enterprise), same-origin check, 5/hour/IP rate limit, honeypot and optional Turnstile when configured. Messages are stored in D1 (`contact_requests`, migration `0006`) and reviewed by superadmins in the admin console **Messages** tab (mark read / archive / restore, audit logged). Success/error states and client validation are implemented; no automatic email is claimed. Personal Gmail was removed from public pages; the owner-supplied role/legal contact email is now shown on public legal/contact pages (D12).
- **A5 — fixed (`p0-pricing.spec.js`)**: “Request for 100 students”, “Request for 300 students”, “Request a call” and plan request form controls work for guests (sign-in prompt) and signed-in learners (preselect plan/note/hint); institution option values distinct.
- **A6 — fixed (`p0-links.spec.js`)**: required anchors `#main`, `#languages`, `#tracks`, `#practice`, `#compete`, `#accounts`, `#institutions`, `#compare`, `#requestSection`, `#editor`, `#data` exist and cross-page hash links resolve.

## P1 (paths, roles, data consistency)

- **B1 — fixed (`p1-content.spec.js`)**: home, learn and playground landing language/track grids, counts and copy now derive from `data/problems.json`, `data/lessons.json`, `data/tracks.json`, `data/languages.json`, `data/plans.json` via `tools/build_home.py` (`--check` enforced); 200 problems / 200 lessons / 10 tracks / 19 editors; track cards link to `/learn/<track>` (Data Structures and Algorithms included); stale “6 tracks / 120 lessons / 8 languages” copy removed. Chose 10 tracks × 20 lessons (200) — see open B1 decision.
- **B2 — verified and fixed (`p1-content.spec.js`)**: each sitemap URL verified; main sitemap now lists only 13 public guest-accessible HTTP-200 pages; gated `/learn*`, `/practice*`, `/problem*` and redirecting `/playground` removed; `/contests`, `/interview`, `/challenges`, `/games`, `/community` linked from the landing footer and app nav. No bare `/playground?lang=python` text remains (only `&only=1&embed=1` iframe embeds). Playground sitemap regenerated without BOM (21 URLs: `/`, `/editor`, 19 `/?lang=` entries), all return 200.
- **B3 — fixed (`p1-content.spec.js`)**: `robots.txt` allows public routes and sitemap URLs while disallowing gated areas (`/practice`, `/learn`, `/problem`, `/batches`, `/awards`, `/data/`, `/playground`, account/admin/auth paths); tests assert no `Disallow` rule blocks a sitemap URL.
- **B4 — fixed (`p1-auth.spec.js`)**: root `functions/_middleware.js` redirects guests from `/profile`, `/account`, `/admin`, `/institution`, `/dashboard`, `/student`, `/subscription`, `/batches`, `/awards`, `/certificate` (also `.html`/trailing slash variants) to `/login?next=<encoded original path+query>`; existing `/learn`, `/practice`, `/problem`, `/data` middlewares remain; `/admin` shell also redirects signed-in non-admin roles to `/profile`; public/auth/assets pass through.
- **B5 — fixed (`p1-content.spec.js`)**: main `404.html` and new branded `playground-site/404.html` return real HTTP 404 with content and navigation home/editor.
- **B6 — documented and reflected in UI (`docs/ARCHITECTURE.md`, index/login/register/learn)**: separate origins do not share cookies, session or progress; standalone playground drafts stay in that browser. Proposed fix if cross-origin sign-in/sync is wanted later: same-site subdomain + shared server session or OIDC broker (not implemented; would change product scope).
- **B7 — fixed (`p1-auth.spec.js`)**: strict same-site allow-list shared in behaviour between `functions/api/_utils.js` (`safeReturnTo`) and `js/login.js` (`safeNext`); accepts only allow-listed page paths with optional query, rejects external/protocol-relative/backslash/control/encoded-trick/login/api paths, strips hashes and caps length. Tested server-side via direct module import and UI login flows (`?next=https://…`, `//evil`, valid `/practice/p001?lang=python`).
- **C1 — implemented (`p7-student-verification.spec.js`, `docs/STUDENT_VERIFICATION.md`, pricing FAQ)**: no-email-attachment flow (one-time signed upload link → private `STUDENT_IDS` object → manual superadmin review through a short-lived audited link → decision → 30-day purge). Pricing FAQ and privacy policy explicitly forbid emailing ID documents.
- **C2 — fixed (`p1-privacy.spec.js`, migration `0005_privacy_and_deletion.sql`)**: `profiles.leaderboard_visible`/`is_minor`; `/api/leaderboard` excludes opted-out and under-18 learners and exposes only username, display name, XP, streak, solved count, institution; `/api/profile` GET/POST persists flags; profile UI checkboxes + privacy policy section (`#leaderboard-privacy`); seed fixtures hidden/minor/privacy and tests for API/UI/restore; account export includes flags.
- **C3 — fixed (`p1-privacy.spec.js`)**: `GET /api/account/delete` impact preview (taught classes, distinct students, assignments, eligible same-institution active instructor/org_admin candidates). `POST` requires `confirm: DELETE`; for teachers either validated `transferTo` (reassigns classes + ensures teacher membership, preserves roster/assignments) or explicit `acknowledgeImpact: true`, otherwise 409 with impact/code; last-superadmin guard preserved. Invalid/self/student/other-institution transfers rejected with no deletion. Profile UI loads impact dialog, offers transfer select or acknowledgement checkbox, type-DELETE confirmation; privacy page updated. Tested preview, refusal, invalid targets, transfer, acknowledge delete, simple learner delete and UI transfer flow.
- **C4 — fixed**: guest vs account capabilities stated on home, login, register, learn and documented in `docs/ARCHITECTURE.md` (compiler open without account; lessons/practice/records/XP/streaks/leaderboards/cohorts require free account; signed-in main session not shared with standalone playground origin).
- **C5 — fixed (`p1-content.spec.js`)**: `tools/build_pricing.py` now also generates `functions/api/_plans.generated.js`; `/api/plans` and pricing cards/table/FAQ share `data/plans.json` with dynamic token counts; Email-domain auto-join and Audit log are `card: true` and present in institution/enterprise features, cards and table; `availablePlans()` no longer duplicates stale copy.

### Role test matrix (`p1-roles.spec.js`)

| Role (seeded account) | Page access | API access | IDOR / privilege escalation checks | Result |
|---|---|---|---|---|
| Guest | Public pages 200; protected pages 302→login | `/api/me` 200 null; leaderboard 200; 18 protected endpoints 401 | n/a | Pass |
| Free learner (`e2e_free`) | `/profile`, `/account`, `/institution`, `/dashboard`, `/student`, `/subscription`, `/batches`, `/awards`, `/certificate`, `/practice`, `/learn` 200; `/admin` 302→`/profile` | profile/export/progress/student overview 200; 14 teacher/institution/admin endpoints 403 | `userId` params ignored on `/api/profile` & export; role/invite escalation 403 | Pass |
| Paid learner (`e2e_paid`, approved Single User record) | Same as learner | Same as learner | Same | Pass |
| Student-India (`e2e_india`, approved Student India record) | Same as learner | Same as learner | Same | Pass |
| Instructor (`e2e_teacher`, e2e-inst) | `/institution` 200; `/admin` 302→`/profile` | own classes 200; other-institution class 403; overview/members ignore `institutionId` query and stay e2e-inst; admin endpoints 403 | cross-institution class GET/PATCH 403; invite 403; export own only | Pass |
| Org admin (`e2e_orgadmin`, e2e-inst) | `/admin` 200 | overview/users scoped institution; other users 403; institutions only own; audit scoped | cross-inst user GET/PATCH 403, role→superadmin 403, self-promote/move institution 403, invites cross-inst/admin roles 403/400 | Pass |
| Enterprise admin (`e2e_ent_admin`, e2e-ent) | `/admin` 200 | overview institution e2e-ent; limits `maxClassesPerTeacher: null`; users scoped e2e-ent even with e2e-inst query; classes plan enterprise | cross-inst class/user 403; superadmin invite/PATCH 400/403 | Pass |
| Platform admin (`e2e_admin`, superadmin) | `/admin` 200 | platform overview stats; cross-institution users/institutions/audit/settings/plan-requests 200 | expected platform scope | Pass |

## P2 (content and consistency)

- **D1 — approved/unchanged**: the owner confirmed the current USD/INR pairs (Single ₹200/$3, Student ₹150/$3, Inst-100 ₹150/$2, Inst-300 ₹50/$1) remain as-is; no prices changed (see below).
- **D2 — fixed**: removed “Cancel anytime”; Single User note and pricing details consistently say billing is arranged directly with no automatic renewal (“nothing renews automatically”).
- **D3 — fixed (`p2-content.spec.js`)**: standardized pricing copy on “students” (Institution — 300 students, minimum 300 students, request buttons/options/JS/pricing copy, admin feature label “user accounts and invitations”); matrix row renamed “Institution seats included” with individual plans “Not included” and institution plans “100 students”/“300 students”/“Configurable / unlimited” — no more “Seats per institution: 1 account”.
- **D4 — fixed**: removed unrelated final sentence (“Contests are practice events and there is no online checkout on this site.”) from the last pricing FAQ answer.
- **D5 — fixed**: hero stats regenerated with four unique labels and no repeated track count inside the lessons stat; test asserts unique labels and no duplicate/old values.
- **D6 — fixed**: adopted American spelling site-wide; corrected HTML copy, JS/API messages, `data/lessons.json`, `data/tracks.json`, docs and regenerated all 200 lesson/track pages (e.g. honours→honors, practising→practicing, labelled→labeled, licence→license, initialise→initialize, behaviour→behavior, colour→color, recognise→recognize, analyse→analyze, optimise→optimize, normalise→normalize, memorisation→memorization, summarise→summarize); preserved database/API enum value `'honour'` while displaying “Honor” in UI. Test scans all HTML text, content data, docs/README and app runtime copy.
- **D7 — fixed**: brand is `CODE SQUARED` in titles, meta/OG/Twitter, headings, footers and mailto subjects; removed remaining brand comment variants; internal identifiers (`CodeSquaredAuth`, `code2_session`, DB `code2-db`, `code_squared_*` storage keys) intentionally preserved for compatibility.
- **D8 — fixed**: JTS GO is clarified everywhere as CODE SQUARED's own built-in teaching language, **separate from the Go programming language**; both have distinct editor/language entries (`jts`, `go`). Corrected all meta/OG descriptions, about page (Learning engine + JTS GO card + removed stale “JTS GO foundations” roadmap item), learn page copy/data, contact/community/leaderboard/terms text, playground editor/landing metadata and `data/languages.json` blurbs.
- **D9 — fixed (`p2-content.spec.js`)**: dynamic counts/labels use 19 languages, frameworks and runtimes; all 19 editors are shown on both home and playground landing (generated from `data/languages.json`) with kind badges `Language` / `Framework` / `Runtime` (Oracle DB and AngularJS included; PyPy3 labeled Runtime/Python-compatible); `login/register` meta claims corrected to 19; page counts/sitemap/API derive from the same data.
- **D10 — DECIDE (open)**: plain-language rewrites beyond clear fixes listed below await copy approval; grammar fixes “CODE SQUARED's own JTS GO…” accepted as part of D8, broader marketing copy left unchanged.
- **D11 — fixed (`p2-content.spec.js`)**: track CTAs say “Start track” (no “Continue track” in track cards; dashboard “Continue tracks” description retained since it is progress-aware); repeated editor/track links have unique accessible names through visible language/track content or `aria-label`s that include the visible link text (e.g. “Course overview for Python Basics”, “Start lesson 1 for Python Basics”) — avoids axe label-in-name violations while keeping names unique.
- **D12 — placeholders added**: Terms: **Last updated: [date to be confirmed]**, section headings for Acceptable use, Accounts, Code, Availability/warranty/liability, Billing and plans, **Refunds and cancellation**, Termination, Governing law and changes, Contact; placeholders `[Refund, cancellation and renewal terms to be confirmed…]`, `[Legal contact email to be confirmed]`; no legal text invented. Privacy: last-updated placeholder and `[Privacy contact email to be confirmed]`. About: Operator details with `[Legal entity name to be confirmed]`, `[Registered address to be confirmed]`, `[Contact email to be confirmed]`, last-updated placeholder.
- **D13 — placeholder/decision**: contact retains “We usually reply within 2 business days.” and adds `Support hours and timezone: [to be confirmed by the site owner].` Actual support hours/timezone need owner confirmation.
- **D14 — fixed/verified (`p2-content.spec.js`)**: split pane preview labels with `·` (“main.py · Python”, “Terminal · output”; textContent no longer concatenates); pricing comparison price/period formatted separately and free period is “free forever · account required” (no “$0 forever”); footer separators verified spaced; “Code² · Free on Cloudflare” not reproducible — brand is CODE SQUARED and no “Free on Cloudflare” text exists on either site (recorded as not reproducible).

## P3 (editor UI, SEO, accessibility, security)

- **E2 — fixed/tested**: font buttons show real minus U+2212 `A−` and `A+`, with accessible labels `A− Decrease editor font size` / `A+ Increase editor font size` (keeps visible text in accessible name and satisfies axe).
- **E3 — verified/tested**: runtime badge shows actual runtime name/state for each language (`Pyodide`, `Clang 22`, `javac + TeaVM`, `JTS GO (built-in)`, etc.).
- **E4 — verified/tested**: default example loads and selects on first open for every language, including fallback default JTS GO.
- **E5 — fixed/tested**: active language tab has visible `.active` styling plus `aria-selected="true"` and `aria-current="true"`; others are cleared on switch/init/share-load; filename and runtime update.
- **E6 — fixed/tested**: playground landing has exactly one `H1` and ordered `H2`/`H3` headings; editor panes have `H2` headings (visually hidden “Code editor” heading for the editor section, visible `H2` “Terminal” and “Visual output”) in both standalone editor and main-site `/playground` embed.
- **E7 — fixed/tested**:
  - Share URL: Base64url-safe JSON hash with unicode support; new 6,000-byte code limit and 16,000-char hash limit; oversized code shows an error and leaves the URL unchanged; special characters (`<img onerror>`, quotes, `& = % +`, unicode, newlines) round-trip through the textarea without script execution; malformed hashes and prototype-polluting language names (`__proto__`) are rejected with a visible safe notice and default example.
  - Download: tested suggested filenames/extensions `main.jts`, `main.py`, and Java class-derived `HelloWorld.java`.
- **E8 — verified/tested**: no-JS notice markup exists for no-JS users and is not shown in the rendered page when JavaScript works (standalone editor and main-site embed).
- **SEO — fixed/tested**:
  - Generated `og-image.png` (1200×630) in root and `playground-site/`; every page now has `og:image` (absolute URL), `og:image:width/height/alt`, `twitter:card=summary_large_image`, `twitter:title`, `twitter:description` (tools updated so regenerated lesson/practice/pricing/plan pages include them).
  - Both sitemaps include valid `<lastmod>` dates on every URL; `playground-site/sitemap.xml` remains BOM-free.
  - Canonical decision documented in `docs/SEO.md`: editor language views keep single canonical `https://playgroundofcodesquared.pages.dev/editor`; landing query views canonical to `/`; sitemap lists language discovery URLs. `/learn/jts` reviewed and kept (session-gated, 200 signed-in, 20 lesson links, clarifies JTS GO vs Go).
- **Accessibility — fixed/tested (`a11y.spec.js`, `p3-editor.spec.js`)**:
  - Axe-core run on every public page, learner page, instructor/org-admin/superadmin panel, playground landing/editor/404 and embedded compiler frames at 1280 and 375: 0 violations.
  - Fixed contrast: primary buttons/nav CTA (`#2563eb`/`#1d4ed8` with white text), app nav labels, awards locked-medal opacity, disabled SSO buttons, editor gutter/placeholder faint color, admin nav labels, inline links underlined to distinguish from body text, primary links/landings, etc.
  - Fixed accessible names/label-in-name: removed conflicting `aria-label`s on editor/track cards (content provides unique names), pane headings, font button names.
  - Fixed scrollable regions keyboard access: table wrappers/preview/code blocks have `tabindex="0"` explicitly where static and via `js/site.js` MutationObserver for dynamic content; landing preview `pre` focusable.
  - Added `prefers-reduced-motion` handling to playground landing (other stylesheets already had it); test confirms transitions ≤0.01s and scroll-behavior auto on both sites at reduce preference.
  - Keyboard-only editor test: skip link first Tab, type/run with Ctrl+Enter, Tab indents, Run button operable via Enter.
  - Reduced motion + focus-visible retained.
- **Security — fixed/tested (`p3-security.spec.js`, `docs/SECURITY.md`)**:
  - Added `Content-Security-Policy` plus `X-Frame-Options: SAMEORIGIN` to `_headers` and `playground-site/_headers` with restrictive `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, scoped script/style/font/connect/worker/frame sources; tests assert headers on main/playground pages, no CSP console errors on key pages, and header files declare policy.
  - Verified session cookie flags `Path=/; HttpOnly; SameSite=Lax; Max-Age=…; Secure`; API responses no-store/nosniff/frame DENY; standalone playground origin has no access to main-site cookie.
  - Verified user code isolation: Node/React/Angular iframes sandbox `allow-scripts` without `allow-same-origin` (tested live Node run + static checks; `app.js` remains byte-identical across both copies); other runtimes run in workers/CDN sandboxes.
  - Verified sign-in rate limit returns 429 after repeated attempts. Contact was mailto-only at P3; P4 added the server-backed `POST /api/contact` endpoint with same-origin check, 5/hour/IP rate limit, honeypot, optional Turnstile and storage for admin review (documented in `docs/SECURITY.md`).
- **Screenshots**: captured in `docs/screenshots/` via `tests/e2e/visual.spec.js`: desktop (`1280×900`) about, contact, home, learn, login, playground-editor, playground-home, practice, pricing, privacy, profile, terms; mobile (`375×812` CSS viewport, DPR 2.75) same set.

## P4 (contact form and admin inbox)

- **A4 contact workflow — implemented (`p4-contact.spec.js`)**: `/contact` fields name, email, role, plan, optional institution/size, message; `?plan=` prefill including `institution` → `institution_100`; client + server validation; success/error states; copy states admins review messages and no automatic email is sent.
- **API (`functions/api/contact.js`)**: `POST /api/contact` requires same-origin `Origin`, validates input, silently accepts honeypot submissions without storing, supports optional Turnstile when keys are configured, limits to 5 submissions/IP/hour, stores in `contact_requests` and writes `contact.submitted` audit entry.
- **Admin inbox (`admin.html`, `js/admin.js`, `/api/admin/contact-requests`)**: superadmin-only Messages tab (`#messages`) lists requests with `new`/`read`/`archived` filter and mark read/archive/restore actions; guest gets 401 and non-superadmins get 403.
- **Privacy/docs**: personal Gmail removed from `contact.html`, `community.html`, `terms.html`; privacy policy row for contact requests; `docs/SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/TESTING.md`, `README.md` updated; migration `0006_contact_requests.sql`.
- **Tests**: `tests/e2e/p4-contact.spec.js` (8 tests: page/no Gmail, plan prefill, UI validation/storage, admin inbox/status, honeypot, server validation/cross-origin, 5/hour rate limit, admin RBAC); contact-admin endpoints added to `p1-roles.spec.js`; axe scans cover `/contact` and `/admin#messages` at desktop and mobile.

## P5 (clean production deployment)

- **Deployment exposure — found and fixed**: the first production deployment from the repository root (commit `593c04a`, and earlier deployments using the same command) published repository-only files because `wrangler pages deploy` ignores only a small hard-coded list and does not read `.assetsignore`. Live probing found `/README.md`, `/CHANGELOG.md`, `/tests/e2e/...`, `/docs/...`, `/migrations/...`, `/tools/...`, `/package.json`, `/wrangler.toml`, `/playground-site/` and `/firebase-debug.log` returning 200; the playground deployment also bundled the root `functions/` APIs.
- **Staging fix (`tools/build_deploy.py`)**: allow-listed staging directories `dist/deploy-main/` (root HTML + public root assets + `css/`, `data/`, `js/`, `learn/`, `practice/`, `vendor/` incl. ignored `vendor/wasm-oj/dist` + `_headers`) and `dist/deploy-playground/` (public standalone compiler assets only). Main deploy runs from repo root so `functions/` is bundled; standalone deploy runs with cwd `dist/deploy-playground` so main-site functions are not duplicated. Removed `.assetsignore`; updated `package.json` deploy scripts, `README.md`, `docs/DEPLOYMENT.md` and `docs/TESTING.md`; added post-deploy verification (repository-only paths 404, standalone `/api/*` 404, main pages/APIs 200, security headers present).
- **Regression test (`p4-deploy.spec.js`)**: written to fail before the staging script existed; verifies forbidden files are absent, required runtime assets are present, `app.js` is byte-identical, and standalone staging contains no `functions/`.
- **Production rollout**: applied remote D1 migrations `0005_privacy_and_deletion.sql` and `0006_contact_requests.sql` (both succeeded); deployed clean main and standalone builds to Cloudflare Pages production; verified live pages/APIs and 404s for repository-only paths on the new deployment URLs.

## P6 (repository-path middleware guard and cache-safe rollout)

- **Edge cache finding**: after the clean P5 main deployment, the new deployment URL returned 404 for repository-only paths but `https://codesquared.pages.dev` still served previously cached copies of removed files (`/README.md`, `/tests/e2e/support/seed-local.js`, `/firebase-debug.log`, `/.assetsignore`, etc.) with `CF-Cache-Status: HIT`, `Age`, and `Cache-Control: public, s-maxage=604800`; deleting the old deployment did not invalidate those cached GET/HEAD responses.
- **Fix (`functions/_middleware.js`)**: root Pages middleware now rejects repository-only files and directories before static assets are consulted, returning a plain `404` with `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`. Blocked paths: `/README.md`, `/CHANGELOG.md`, `/CONTRIBUTORS.md`, `/package.json`, `/package-lock.json`, `/wrangler.toml`, `/playwright.config.js`, `/serve.py`, `/firebase-debug.log`, `/probe-worker.js`, `/.assetsignore`, `/.gitignore`, `/.npmrc`, and `/tests/*`, `/docs/*`, `/tools/*`, `/migrations/*`, `/functions/*`, `/playground-site/*`, `/test-results/*`, `/node_modules/*`, `/.git/*`, `/.wrangler/*`. Normal public pages and APIs are unaffected.
- **Test**: added a third HTTP test in `p4-deploy.spec.js` asserting blocked paths return 404 with `no-store` on the local main server (even though repository files exist in the local root) and 404 on the standalone static server, while `/`, `/contact`, `/pricing` and `/api/plans` remain 200.
- **Rollout**: redeployed main; verified `https://codesquared.pages.dev/README.md`, `/tests/...`, `/docs/...`, `/migrations/...`, `/tools/...`, `/package.json`, `/wrangler.toml`, `/firebase-debug.log`, `/.assetsignore`, `/playground-site/*` now return 404 `no-store` on the production alias; deleted superseded deployment-specific URLs on both Pages projects that had been uploaded from the repository root or bundled main-site Functions.

## P7 (per-language editors and Student India verification)

- **B2/B3 — crawlable editor pages**: `tools/build_static.py` generates
  `playground-site/editor/<key>/index.html` for all 19 languages with absolute
  assets, per-language title/description, self-canonical and `og:url`; shared
  `app.js` reads the language from `/editor/<key>/` when no `?lang=` is present.
  The playground sitemap now lists the 19 clean URLs instead of `?lang=` landing
  links, `docs/SEO.md` records the decision, and deploy staging includes all
  generated pages. In-app `?lang=...&only=1` links still work.
- **C1 — student verification**: migration `0007` adds verification and hashed
  single-use token tables; private KV binding `STUDENT_IDS` stores uploaded IDs.
  Signed-in students can request the Student (India) plan and upload through a
  one-time link. Superadmins get a Student IDs tab to create links, open IDs via
  five-minute audited links, approve/reject/request more info, and purge now.
  Approval records a one-year verification date; documents are deleted after 30
  days. Rejections mark the plan request rejected; no email or billing is sent.
- **Rollout**: remote migration `0007` applied; main deployment
  `0e14db4b-c86f-4bf9-ac8b-fd765d33b941` and playground deployment
  `a143d8cc-7a3f-45bf-b7e3-6099b6f1742a` are live. Verified the new pricing/privacy
  copy, gated student-verification page, `/editor/<key>/` canonicals, sitemap,
  API responses, security headers, and 404s for repository-only paths; removed
  the superseded P5/P6 deployments.
- **Copy and docs**: pricing CTA says “Request Student (India) plan”; FAQ and
  privacy policy state that ID documents are never accepted by email and explain
  the 30-day retention. `docs/STUDENT_VERIFICATION.md`, `docs/ARCHITECTURE.md`,
  `docs/DATABASE_SCHEMA.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md` and README
  reflect the implemented workflow and migration.

## Owner legal and contact details (2026-12-21)

- Source: the owner's published sites `https://jaytechsolutions.dpdns.org/` and
  `https://sethuschoolsofskills.in/` (including its `llms.txt`). The product-facing
  brand remains **CODE SQUARED**; these are operator/legal details only.
- Legal entity: **Sethupathi Technologies LLP**.
- Registered address: **RMK Towers, 3rd Floor, 43/3A8 Perumal Kovil Street,
  opposite BSNL office, Tenkasi 627811, Tamil Nadu, India**.
- Contact/legal email: **Contact@jaytechsolutions.dpdns.org**; phone:
  **+91 90033 68894**; support hours: **Mon–Sat, 9:30–18:30 IST**.
- `about.html`, `terms.html`, `privacy.html` and `contact.html` now use these
  details instead of placeholders, and their last-updated dates are 21 December
  2026. At that commit the refund/cancellation section still held the
  unpublished placeholder; it was replaced by the owner-approved policy on
  22 December 2026 (`6f6bdc1`).

## Live demo accounts (2026-12-21)

- Created on `https://codesquared.pages.dev` through live sign-up and invitation
  flows; credentials were shared with the owner separately and are not stored in
  the repository.
- `demo_normal` — student, no institution (free/normal learner).
- `demo_single` — student, no institution (single/personal student; individual
  paid plans remain contact-request only and have no stored plan flag).
- `demo_admin` — organization admin of **Demo Institution** (Institution plan,
  100 seats).
- `demo_enterprise` — organization admin of **Demo Enterprise Academy**
  (Enterprise plan, unlimited classes).
- `demo_teacher` — instructor at **Demo Institution** (signed up via admin
  invitation); created `Demo Python Class` (join code `S9VMFB4`).
- `demo_student` — student at **Demo Institution** (signed up via admin
  invitation); joined `Demo Python Class`.
- Verified API login, role/institution claims, protected page access, admin
  scope, plan limits, teacher class creation, and student join. Browser login
  checks passed for all six; the temporary admin provisioning session and test
  sessions were removed afterward.

## Post-audit fixes (2026-12-22)

- **Guest problem preview regression — fixed**: the public home page fetched
  `/data/problems.json`, which is gated in `functions/data/_middleware.js`, so
  signed-out visitors saw “Problems could not be loaded” and the public Compete
  page showed “Could not load problems.” Added public
  `GET /api/preview/problems`, which returns list metadata only (`id`, `title`,
  `difficulty`, `topics`, `supportedLanguages`); full statements, examples,
  tests and starter code stay behind the signed-in `/data/problems.json`.
  `index.html` and `js/compete.js` now use the preview endpoint. Deployed as
  `a3608d51-ddb4-42d9-8c11-315823328af1` (`19a976e`); live checks confirmed
  signed-out home and Compete rows render with no console or HTTP errors, the
  preview returns metadata only, `/data/problems.json` stays 401 `no-store`,
  repository-only paths stay 404 `no-store`, and the six demo accounts still
  sign in (test sessions cleaned up).
- **E2E seed on Windows paths with spaces — fixed**: `seed-local.js` now quotes
  the D1 persistence and SQL file paths passed through `cmd.exe`, and prints
  migration guidance when the local D1 database has not been migrated.
- **Tests**: added guest home preview, preview metadata/contract and gated
  `/data/problems.json`, and guest Compete checks in `p0-loading.spec.js`.
  `npm test` passes; Playwright **118 passed** (desktop 113 + mobile 5), 0 failures.

## Refund policy publication (2026-12-22)

- Owner confirmed the draft defaults on 22 December 2026: Single User refund
  window 7 days; Institution/Enterprise 14 days; unused full months basis;
  third-party payment fees deducted; onboarding deducted as provided; refunds
  within 10 business days; Student (India) failed verification may pay the
  difference or receive an unused-period refund; upgrades when paid and
  downgrades at period end; verified billing errors corrected.
- `terms.html` section 6 is now “Refunds, cancellation and renewal” with
  Billing, Cancellation, Refunds, Plan changes and How to request text. Terms
  last updated 22 December 2026; no policy placeholders remain.
- `p2-content.spec.js` asserts the published policy text and no bracket
  placeholders. `npm test` passed; Playwright **118 passed** (113 desktop +
  5 mobile), 0 failures. `docs/REFUND_POLICY_DRAFT.md` records the confirmed
  decisions; the Terms screenshots were refreshed.
- Deployed as `9a6e1dd4-6719-4f90-a3d7-71f78c2fc27e` (`6f6bdc1`); live check
  confirmed `/terms` shows the policy with no placeholders, working `/contact`
  and mailto links in section 6, no console/HTTP errors on `/terms` or
  `/pricing`, `/api/preview/problems` 200 and `/data/problems.json` still 401
  for guests. Superseded deployment `a3608d51...` was deleted.

## Competitor parity — P8 (2026-12-22)

- Compared public product pages for LeetCode, HackerRank, CodeChef,
  GeeksforGeeks, Exercism and Codewars; full comparison and intentionally
  unbuilt items are in `docs/COMPETITOR_GAP_ANALYSIS.md`.
- **Practice sheets** — `data/sheets.json` defines 7 curated sets (Start Here:
  First 30, Arrays Core, Strings Core, Math & Number Logic, Sorting/Searching &
  Hashing, Recursion & DP Focus, Interview Warmup) over the existing 200
  problems. `/practice` shows sheet cards with solved counts, filters rows by
  sheet, and supports deep links for `sheet`, `topic`, `difficulty`, `status`,
  `q` and `lang`. Validation checks every sheet ID against `problems.json`.
- **Problem pages** — private notes per problem (saved locally and synced via
  `/api/progress`), “My submissions” table for the problem, related problems by
  shared topic, and previous/next navigation in the header and footer.
- **Submission history** — Profile now shows a “Recent submissions” table with
  problem title, verdict, language and tests passed (latest 25 of the stored
  history; the API returns the latest 100).
- **Lesson progress sync** — marking a lesson read or unmarking it saves
  locally and syncs the lesson list to the account; track pages, `/learn` and
  the dashboard merge account lesson reads. Fixed the track-page read counter
  (generated row IDs are `read-lNN`, so the old `lesson-` prefix check always
  showed 0 reads), and `/learn` “Mark read” now records lesson progress too.
- **Dashboard** — 16-week activity calendar from real activity data, real
  lesson titles and links, all 10 tracks counted for the full-track
  achievement, and a link to practice sheets.
- **Interview prep** — topic-filtered practice links, curated sheet links,
  19 core CS questions with expandable answers, and a practice routine; clearly
  labeled as study prompts, not real company interview questions.
- **Games** — playable 60-second Quiz sprint built from the 400 lesson quiz
  questions; question data stays behind the signed-in `/data/lessons.json`
  gate, guests get a sign-in prompt, and best score is browser-local.
- **Server-side** — migration `0008_learning_progress.sql` adds
  `progress.notes_json` and `progress.lessons_json`; `/api/progress` validates
  notes (`pNNN` keys, 4,000 chars, 500 entries) and lessons (`lNN`/`lNNN` IDs,
  deduplicated, 400 max), with empty-string note deletion and lesson-list
  replacement only when supplied. Browser-posted solved/XP/streak/last-active
  values stay ignored; only accepted judge verdicts update them.
  `/api/account/export` includes notes and lessons.
- **Tests** — `npm test` passes (protocol, content validation including sheets,
  integrity, build checks). New `tests/e2e/p8-learning.spec.js` (8 tests) covers
  sheets/deep links/progress, notes sync, submission panels, lesson sync and
  unmark, progress API validation/authority, dashboard/profile, interview Q&A
  and quiz sprint. Full Playwright run: **126 passed** (121 desktop + 5 mobile),
  0 failures, 0 axe violations.
- **Live verification** — remote D1 migration `0008` applied, then deployed as
  `18e645d4-50b4-4dc5-a9bb-7fbcd9611d9d` (`2f57967`). Live checks confirmed
  guest pages (`/interview` 19 Q&A, `/games` sign-in prompt, `/practice`
  redirect, `/api/preview/problems` 200, `/data/problems.json` and
  `/data/lessons.json` 401, repository paths 404 `no-store`) and signed-in
  flows on `demo_normal`: sheet filter showed 25 problems, problem note saved,
  reloaded and cleared via `/api/progress`, related/next links present, lesson
  read synced to the account, appeared as “1 of 20” on the track page and was
  unmarked, Profile submissions panel and dashboard 112-cell calendar rendered,
  quiz sprint answered a question, and `/interview` answers opened — with 0
  console/HTTP errors. Demo test sessions were deleted afterward.
- **Not added / not faked (P8 snapshot; P9 follow-up implemented most of these)**: P8 had not added AI mentor/hints, per-problem discussion forums, rated contests/ratings, company-style sets, hiring assessments or similarity-based integrity review. P9 implemented those (except human mentoring, cash prizes, video editorial production and live AI provider keys); see `docs/COMPETITOR_GAP_ANALYSIS.md`.

## Open DECIDE questions for the owner

1. **A4 — Role/legal email — supplied/implemented**: the server-backed contact form is live (stored for superadmin review; no automatic email). Personal Gmail is no longer exposed; `Contact@jaytechsolutions.dpdns.org` is now shown on About, Terms, Privacy and Contact. Turnstile remains optional until keys are configured; the form has rate limiting + honeypot meanwhile.
2. **B1 — Tracks/lessons scope**: current implementation reconciles on **10 tracks × 20 lessons = 200 lessons** (matching existing sitemap/data and `data/tracks.json`); confirm you want to keep 10/200 rather than trimming to 6/120.
3. **D1 — USD pricing consistency — decided/approved**: the owner confirmed the current dual prices stay: Single ₹200/$3, Student ₹150/$3, Inst-100 ₹150/$2, Inst-300 ₹50/$1. No pricing code or data changed.
4. **D10 — Plain-language copy rewrites**: audit mentions awkward phrases to be approved by you; I only made required grammar fixes (e.g. “CODE SQUARED's own JTS GO…”). Please provide/approve the copy list if you want broader rewrites (e.g. hero/feature card phrasing, pricing FAQ wording).
5. **D12 — Legal details — decided/implemented**: entity, address, contact/legal email and last-updated dates are filled from the owner's published sites. The refund, cancellation and renewal policy was approved by the owner and published in Terms on 22 December 2026 (section 6; Terms last updated 22 December 2026). The confirmed decisions are recorded in `docs/REFUND_POLICY_DRAFT.md`.
6. **D13 — Support response time/timezone — decided/implemented**: keep “We usually reply within 2 business days.” and show the owner's hours as “Mon–Sat, 9:30–18:30 IST.”
7. **C1 — Student (India) verification — decided/implemented**: owner approved the no-email flow with 30-day retention, one-year verification validity, one document per student, JPEG/PNG/WebP/PDF up to 5 MB, and no institution-domain substitute for ID upload.
8. **B2/B3/Playground canonical — decided/implemented**: gated `/learn*`/`/practice*`/`/problem*` and redirecting `/playground` stay out of the main sitemap; each language now has a crawlable `/editor/<key>/` page with its own canonical, replacing the earlier single-canonical choice.
9. **A4-related security**: configure `TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY` to enable Turnstile on login/register/contact; currently contact relies on same-origin + 5/hour/IP rate limit + honeypot. Decide whether automatic email notification should be added (none currently; admins review the Messages inbox).

## Not fixed / blocked (with reasons)

- **Turnstile**: site/secret keys not configured; Wrangler OAuth token cannot create widgets. Auth endpoints skip verification when unset; set `TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY` to enable.
- **Judge fallback / self-hosted Judge0**: primary/fallback URL/key env not configured; public `https://ce.judge0.com` is the active Judge0-compatible service. Server-side verification via `POST /api/judge` remains authoritative.
- **SSO**: Firebase Auth is configured live; Cloudflare Access/OIDC enterprise SSO requires IdP credentials not available.
- **Payment processing / automatic email delivery / checkout**: intentionally not integrated; plan requests remain request/review and contact messages are stored for admin review, with no fake checkout or email-delivery claims. Student (India) verification is implemented and does not send email.
- **CODE SQUARED superadmin temporary password** (from earlier setup) still needs to be changed manually.
- **Competitor features**: P9 added hints/editorials, guided/AI-configurable mentor (guided fallback live; AI provider keys remain unset), per-problem discussions/solution sharing, company-style practice sets, rated weekly practice contests with digital badges, timed assessments and similarity-based integrity review (`docs/COMPETITOR_GAP_ANALYSIS.md`). Still not built/configured: human mentoring/mock interviews (excluded by owner instruction), video editorial production, cash prizes, live AI provider credentials, broader discussion reporting/moderation tooling, and additional problem-language judge coverage.
- **Production deployment state**: remote D1 migrations `0005` through `0011` are applied locally and remotely; clean builds are deployed to Cloudflare Pages production (main `29be48be-2b2f-422c-98b4-ae60a3752ddd` from `cee99ff`, playground `9f34160c-bacc-4bdd-9ddd-ab325b77f2c8` from `7753fec`) and commits are pushed. Superseded main deployments were removed and repository-only paths return 404 `no-store` on the main origin; the standalone origin is static-only (`/api/*` 404). Future deploys must use `python -X utf8 tools/build_deploy.py` and the staging directories in `docs/DEPLOYMENT.md` — never deploy the repository root. The superadmin temporary password still needs manual rotation.

## Verification evidence files

- Tests: `tests/e2e/*.spec.js` (P0/P1/P2/P3/P4/P5/P6/P7, a11y, visual)
- Screenshots: `docs/screenshots/`
- Docs: `docs/TESTING.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/SEO.md`, `docs/STUDENT_VERIFICATION.md`
- Latest Playwright JSON/HTML reports generated under `tests/e2e/report/` and `tests/e2e/results.json` (ignored build artifacts).
