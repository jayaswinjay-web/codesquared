# Deployment (Cloudflare Pages)

`wrangler pages deploy` ignores only a small hard-coded list (`node_modules`,
`.git`, `.wrangler`, `functions`, `_headers`, `_redirects`, etc.) and does
**not** read `.assetsignore`. Never deploy the repository root: that publishes
`tests/`, `docs/`, `migrations/`, `tools/`, `package.json`, local logs and
`playground-site/` as public assets.

Always build the minimal staging directories first (written under the
git-ignored `dist/` directory):

```bash
python -X utf8 tools/build_deploy.py
```

This produces:

- `dist/deploy-main/` — public main-site HTML, JS/CSS, data, lessons, practice
  pages, vendored runtimes and `_headers`.
- `dist/deploy-playground/` — static standalone compiler assets and `_headers`.

`tests/e2e/p4-deploy.spec.js` fails if repository-only files or main-site
`functions/` appear in the staging output.

## Main site (codesquared)

- Project: `codesquared`
- Repository root keeps `functions/`, `wrangler.toml` and `migrations/`.
  Wrangler bundles `<cwd>/functions`, so deploy from the repository root while
  pointing at the staging directory:

```bash
python -X utf8 tools/build_deploy.py --target main
npx wrangler pages deploy dist/deploy-main --project-name=codesquared --branch=main --commit-dirty=true
```

Or run `npm run deploy` from the repository root.

## Standalone compiler (playgroundofcodesquared)

- Project: `playgroundofcodesquared`
- Static-only. Deploy with the working directory set to
  `dist/deploy-playground` so the main-site `functions/` directory is not
  bundled onto the standalone origin:

```bash
python -X utf8 tools/build_deploy.py --target playground
cd dist/deploy-playground
npx wrangler pages deploy . --project-name=playgroundofcodesquared --branch=main --commit-dirty=true
```

Or run `npm run deploy:playground` from the repository root.

## Post-deploy verification

- On `https://codesquared.pages.dev`, these repository-only paths must return
  **404**: `/README.md`, `/CHANGELOG.md`, `/tests/e2e/p1-content.spec.js`,
  `/docs/DEPLOYMENT.md`, `/migrations/0006_contact_requests.sql`,
  `/tools/build_home.py`, `/package.json`, `/wrangler.toml`,
  `/playground-site/`, `/firebase-debug.log`.
- On `https://playgroundofcodesquared.pages.dev`, `/api/*` must return **404**
  (static-only site) and `/`, `/editor`, `/404.html` must return 200/404 as
  expected.
- Main site pages and APIs remain reachable: `/`, `/contact`, `/pricing`,
  `/api/auth/config`, `/api/plans`, `/api/leaderboard`.
- Security headers from `_headers` (CSP, COOP/COEP, nosniff, frame options)
  must be active on both origins.
- Old deployment-specific URLs (`<hash>.codesquared.pages.dev`) are public too;
  delete superseded deployments that were uploaded from the repository root.

## Initial platform administrator

Configure a one-time bootstrap secret for the Pages project, then register with it:
```bash
npx wrangler pages secret put BOOTSTRAP_ADMIN_TOKEN --project-name=codesquared
```
Enter a random secret of at least 32 characters and keep it outside the repository. The first registration must supply this token to become `superadmin`. Once a superadmin exists, the bootstrap path is disabled; delete or rotate the secret afterwards:
```bash
npx wrangler pages secret delete BOOTSTRAP_ADMIN_TOKEN --project-name=codesquared
```
Secrets changes apply on the next deployment.

## D1

- Bindings: `DB` / `code2-db` (D1) and `STUDENT_IDS` (private KV for Student India ID uploads, see `wrangler.toml`)
- Apply migrations:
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

## Optional environment variables

Set with `npx wrangler pages secret put NAME --project-name=codesquared` (or in the Pages dashboard). Changes require a redeploy.

### Verified judge
- `JUDGE_API_URL` — base URL of a Judge0-compatible execution service (default `https://ce.judge0.com`).
- `JUDGE_API_KEY` — optional token sent as `x-auth-token`.
- `JUDGE_FALLBACK_URL` — optional second Judge0-compatible endpoint used when the primary fails.
- `JUDGE_FALLBACK_API_KEY` — optional token for the fallback endpoint.
- Last-resort fallback: if every configured Judge0-compatible endpoint fails or returns 5xx/429, `/api/judge` calls Paiza's public runner API (`https://api.paiza.io`) server-side for `python`, `javascript`, `c`, `cpp`, `java` and `csharp`, then computes the verdict from the server copy of the tests. Disable with `JUDGE_DISABLE_PAIZA=1`, or point at a private runner with `JUDGE_PAIZA_URL` / `JUDGE_PAIZA_API_KEY` (default API key `guest`).

### Firebase Auth (Google + email)
- `FIREBASE_PROJECT_ID`
- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN` (optional; defaults to `<project-id>.firebaseapp.com`)

Enable Google and Email/Password providers in Firebase Console and add the site domains under Authorized domains.

### Enterprise SSO
- Cloudflare Access: `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`
- Generic OIDC: `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, optional `OIDC_REDIRECT_URI`, `OIDC_NAME`, `OIDC_SCOPES`, `OIDC_PROMPT`, `OIDC_TRUST_EMAIL`

### AI mentor (optional)
- `AI_API_URL` — full OpenAI-compatible chat-completions endpoint URL
- `AI_API_KEY` — bearer token for that endpoint
- `AI_MODEL` — model name (defaults to `gpt-4o-mini` for the HTTP provider, or `@cf/qwen/qwen2.5-coder-32b-instruct` for an `AI` Workers binding)
- A Workers AI binding named `AI` is declared in `wrangler.toml` (`[ai] binding = "AI"`) and is the live provider on the main deployment. Workers AI usage counts against the Cloudflare account's Workers AI allowance; set `AI_MODEL` to choose another current catalog model.

If the provider call fails or is unavailable, the problem-page mentor falls back to built-in guided hints and says so; it never pretends to be AI. Hidden test data and reference solution code are not sent to providers.

### Turnstile bot protection
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`

Both must be present for the challenge to render and be verified on login/register and contact submissions.

### Billing / contact (optional)
- `STRIPE_LINK_INSTITUTION`, `STRIPE_LINK_ENTERPRISE` — optional payment links shown on pricing; no checkout is faked when absent.
- `SALES_CONTACT_EMAIL` — sales contact shown on pricing. Contact-form messages are stored in D1 for superadmin review.

## Notes
- `_headers` must be deployed (COOP/COEP) for both sites.
- Deploy only from `dist/deploy-main/` and `dist/deploy-playground/`; never deploy the repository root.
- SSO/Turnstile/payment features remain honestly unavailable until configured.
