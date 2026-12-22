# Testing

## Fast checks

Run from the repository root:

```bash
npm test
```

This runs:

- `npm run test:protocol` — compiler iframe message origin, schema, and language-registry checks.
- `npm run test:content` — JSON/structural checks for `data/problems.json` and `data/lessons.json` (200 problems, 200 lessons, unique IDs, test cases, starter code).
- `npm run test:integrity` — server-verified judging owns solves, XP, streaks and rankings (clients cannot mark solves).
- `npm run test:build` — regenerates nothing, but fails if any generated output is stale:
  `tools/build_home.py --check` (`index.html`, `learn.html`, `playground-site/index.html`),
  `tools/build_static.py --check` (`practice.html`, `practice/*.html`, both sitemaps),
  `tools/build_lessons.py --check` (200 lesson pages + 10 track overviews),
  `tools/build_pricing.py --check` (`pricing.html`, `functions/api/_plans.generated.js`).

## Build tools

```bash
python -X utf8 tools/build_home.py       # index.html, learn.html, playground-site/index.html
python -X utf8 tools/build_static.py     # practice pages, sitemaps + lastmod
python -X utf8 tools/build_lessons.py    # 10 tracks x 20 lesson pages
python -X utf8 tools/build_pricing.py    # pricing.html + generated API plan data
```

All builders are deterministic and support `--check`.

## End-to-end tests (Playwright)

The E2E suite lives in `tests/e2e/`. It uses Playwright's Chromium with two
projects: `desktop` (1280x900) and `mobile` (Pixel 5, 375x812 CSS viewport for
screenshots/a11y/visual specs). The default configuration starts:

- Main site: `wrangler pages dev . --port 8788 --persist-to <PERSIST_DIR>`
- Playground: `wrangler pages dev playground-site --port 8789 --persist-to <PERSIST_DIR>-playground`

and `tests/e2e/support/global-setup.js` seeds deterministic accounts into the
local D1 database via `tests/e2e/support/seed-local.js`.

### Local database setup

Apply all migrations to the local persistence directory before the first run
(fresh databases need `0001` through `0011`; existing local databases created
before P1 need `0005`, those created before P8 need `0008`, and those created
before P9 need `0009`–`0011`):

```bash
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0001_init.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0002_enterprise_auth.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0003_batches_awards.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0004_judge.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0005_privacy_and_deletion.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0006_contact_requests.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0007_student_verification.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0008_learning_progress.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0009_discussions.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0010_rated_contests.sql
npx wrangler d1 execute code2-db --local --persist-to F:\vhtemp\opencode\wrangler-state --file migrations/0011_assessments.sql
```

Seeded accounts all use password `E2ePass123!` (see `tests/e2e/support/seed-local.js`
and `ACCOUNTS` in `tests/e2e/support/helpers.js`): guest (no login), free,
paid, student-India, hidden/minor/privacy learners, instructor, `org_admin`
and students in `e2e-inst`, a second institution `e2e-other`, an enterprise
institution `e2e-ent`, platform superadmin, and throwaway deletion fixtures.

### Running

```bash
# Full suite (starts servers + seeds automatically)
npx playwright test

# Group specs
npm run test:e2e:p0
npm run test:e2e:p1
npm run test:e2e:p2
npm run test:e2e:p3

# Reuse already-running local servers and seeded data
WRANGLER_PERSIST='F:\vhtemp\opencode\wrangler-state' E2E_SKIP_SERVERS=1 npx playwright test
# (add E2E_SKIP_SEED=1 to skip re-seeding; account-deletion specs delete their throwaway fixtures)
```

Specs by area:

- `p0-links.spec.js`, `p0-loading.spec.js`, `p0-editor-lang.spec.js`, `p0-pricing.spec.js` — language links, loading/error/empty states (including the guest home preview and public `/api/preview/problems` metadata contract), editor language routing, pricing request CTAs.
- `p1-auth.spec.js` — guest auth redirects, safe `?next=` allow-list, login return paths.
- `p1-content.spec.js` — data-driven home/learn/playground content, sitemap/robots, real 404s, C1/C4/C5 docs & plan consistency.
- `p1-privacy.spec.js` — leaderboard visibility/minor exclusion, profile privacy toggles, deletion impact preview, transfer/acknowledge/refusal, deletion UI.
- `p1-roles.spec.js` — role matrix: guest, free, paid, student-India, instructor, org admin, enterprise admin, platform admin (page access, API access, profile/institution IDOR, privilege escalation).
- `p2-content.spec.js` — pricing copy/seats/FAQ/hero, American spelling, brand form, JTS GO vs Go, 19 language cards/kinds, start-track wording and unique link names, owner legal/contact details, published refund policy, support hours, run-together text.
- `p3-editor.spec.js` — E2–E8 editor a11y states/default example/share URL limits & XSS safety/download filenames, no-JS notice, keyboard-only run, Open Graph/Twitter images, sitemap `lastmod`, canonical decision, `/learn/jts` review, reduced motion.
- `p3-security.spec.js` — CSP/security headers, CSP console errors, cookie flags, origin isolation, sandboxed iframe checks, login rate limit, contact workflow.
- `p4-contact.spec.js` — contact form validation, `?plan=` prefill, honeypot, persistent message storage, admin inbox review/status updates, contact rate limit, role checks, no personal Gmail exposure.
- `p7-student-verification.spec.js` — gated upload page, one-time token, file validation, private storage, superadmin review/decision, short-lived object view, purge, and superadmin-only RBAC.
- `p8-learning.spec.js` — practice sheets and deep links, sheet progress, problem notes sync, problem navigation/related problems, per-problem and profile submission history, lesson sync/unmark, `/api/progress` validation and server-authoritative XP/solves, dashboard activity calendar, interview Q&A, and the quiz sprint game.
- `p9-features.spec.js` — hints/editorial/mentor (guided mode), discussions and solution sharing (API + UI), company-style sets, rated weekly contest API/UI and rating/one-attempt rule, assessments API/UI including staff results and integrity RBAC, and `/assessments` gating.
- `p4-deploy.spec.js` — clean Cloudflare Pages staging: main/playground staging exclude repository-only files (`tests`, `docs`, `migrations`, `tools`, `README`/`CHANGELOG`, `wrangler.toml`, local logs, `.git`), include required runtime assets (including ignored `vendor/wasm-oj/dist` builds), keep `app.js` byte-identical, and keep main-site `functions/` out of the standalone compiler staging; also verifies repository-only paths return 404 (`Cache-Control: no-store`) on the local main server via middleware and on the standalone static server.
- `a11y.spec.js` — axe-core scans (WCAG 2 A/AA + 2.1 A/AA) on every page template at desktop 1280 and mobile 375; expects zero violations. Includes gated learner pages, staff/admin panels, playground landing/editor/404, and embedded compiler iframes.
- `visual.spec.js` — desktop 1280 and mobile 375 screenshots into `docs/screenshots/` plus horizontal-overflow assertions.

Last recorded run: 126 Playwright tests passed (`desktop` 121 + `mobile` 5 for
`a11y.spec.js`/`visual.spec.js`), 0 failed, 0 axe violations, 0 horizontal overflow.
(Update this line if the suite changes.) Screenshots live in `docs/screenshots/`.

## Manual / deployment checks

- Apply `migrations/0005_privacy_and_deletion.sql`, `migrations/0006_contact_requests.sql`, `migrations/0007_student_verification.sql`, `migrations/0008_learning_progress.sql`, `migrations/0009_discussions.sql`, `migrations/0010_rated_contests.sql` and `migrations/0011_assessments.sql` to remote D1 before deploying.
- Build staging with `python -X utf8 tools/build_deploy.py` and deploy only `dist/deploy-main/` (main) or `dist/deploy-playground/` with that cwd (standalone); never deploy the repository root because `wrangler pages deploy` does not honor `.assetsignore`.
- After deploying, verify repository-only paths (`/README.md`, `/CHANGELOG.md`, `/tests/...`, `/docs/...`, `/migrations/...`, `/tools/...`, `/package.json`, `/wrangler.toml`, `/playground-site/`, `/firebase-debug.log`) return 404 on the main origin with `Cache-Control: no-store` (the root middleware blocks them even if an edge-cached copy or stray file exists) and `/api/*` returns 404 on the standalone origin.
- Verify Cloudflare Pages `_headers` are active on both projects (CSP, COOP/COEP, nosniff, frame options).
- Verify Turnstile, Judge0 fallback, and SSO environment variables only when their providers are configured.
- Do not commit secrets.
