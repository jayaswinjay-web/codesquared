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

## D1
- Database binding: `DB` / `code2-db` (see `wrangler.toml`)
- Apply migrations:
  ```bash
  npx wrangler d1 execute code2-db --remote --file=migrations/0001_init.sql
  npx wrangler d1 execute code2-db --remote --file=migrations/0002_enterprise_auth.sql
  ```

## Notes
- `_headers` must be deployed (COOP/COEP) for both sites.
- Do not deploy `node_modules`.
- SSO/payment env vars are optional; features remain honestly unavailable until configured.
