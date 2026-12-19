# Deployment (Cloudflare Pages Free)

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
Before allowing the first account to register, configure a one-time bootstrap secret for the Pages project:

```bash
npx wrangler pages secret put BOOTSTRAP_ADMIN_TOKEN --project-name=codesquared
```

When prompted, enter a randomly generated secret of at least 32 characters and keep it outside the repository. The first account registration must supply this secret to receive the `superadmin` role. After the first administrator exists, later registrations cannot use this mechanism to obtain elevated roles. Remove or rotate the secret after bootstrap.

## D1
- Database binding: `DB` / `code2-db` (see `wrangler.toml`)
- Apply migrations:
  ```bash
  npx wrangler d1 execute code2-db --remote --file=migrations/0001_init.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0002_enterprise_auth.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0003_batches_awards.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0004_judge.sql
  ```

## Notes
- `_headers` must be deployed (COOP/COEP) for both sites.
- Do not deploy `node_modules`.
- SSO/payment env vars are optional; features remain honestly unavailable until configured.
