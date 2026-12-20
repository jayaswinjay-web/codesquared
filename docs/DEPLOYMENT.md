# Deployment (Cloudflare Pages)

## Main site (codesquared)
- Project: `codesquared`
- Root contains static assets + `functions/` + `migrations/`
- Deploy:
  ```bash
  npx wrangler pages deploy . --project-name=codesquared --branch=main --commit-dirty=true
  ```

## Standalone compiler (playgroundofcodesquared)
- Folder: `playground-site/`
- Deploy:
  ```bash
  npx wrangler pages deploy playground-site --project-name=playgroundofcodesquared --branch=main --commit-dirty=true
  ```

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
- Database binding: `DB` / `code2-db` (see `wrangler.toml`)
- Apply migrations:
  ```bash
  npx wrangler d1 execute code2-db --remote --file=migrations/0001_init.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0002_enterprise_auth.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0003_batches_awards.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0004_judge.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0005_privacy_and_deletion.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0006_contact_requests.sql
  ```

## Optional environment variables
Set with `npx wrangler pages secret put NAME --project-name=codesquared` (or in the Pages dashboard). Changes require a redeploy.

### Verified judge
- `JUDGE_API_URL` — base URL of a Judge0-compatible execution service (default `https://ce.judge0.com`).
- `JUDGE_API_KEY` — optional token sent as `x-auth-token`.
- `JUDGE_FALLBACK_URL` — optional second Judge0-compatible endpoint used when the primary fails.
- `JUDGE_FALLBACK_API_KEY` — optional token for the fallback endpoint.

### Firebase Auth (Google + email)
- `FIREBASE_PROJECT_ID`
- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN` (optional; defaults to `<project-id>.firebaseapp.com`)

Enable Google and Email/Password providers in Firebase Console and add the site domains under Authorized domains.

### Enterprise SSO
- Cloudflare Access: `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`
- Generic OIDC: `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, optional `OIDC_REDIRECT_URI`, `OIDC_NAME`, `OIDC_SCOPES`, `OIDC_PROMPT`, `OIDC_TRUST_EMAIL`

### Turnstile bot protection
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`

Both must be present for the challenge to render and be verified on login/register.

### Billing / contact (optional)
- `STRIPE_LINK_INSTITUTION`, `STRIPE_LINK_ENTERPRISE` — optional payment links shown on pricing; no checkout is faked when absent.
- `SALES_CONTACT_EMAIL` — sales contact shown on pricing.

## Notes
- `_headers` must be deployed (COOP/COEP) for both sites.
- Do not deploy `node_modules` or untracked local experiments.
- SSO/Turnstile/payment features remain honestly unavailable until configured.
