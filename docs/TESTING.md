# Testing

## Manual checks performed
- `node --check` for main JS runtime files.
- Local static server and browser smoke checks for playground (previous runs in this workspace).
- JSON validation for `data/problems.json`.
- Page load checks for new pages via local server/browser.

## Required before production release
- Run full Playwright smoke for all pages and main flows.
- Verify problem links, filters, and playground handoff.
- Verify mobile layouts.
- Verify Cloudflare Pages deploy.
- Verify no secrets in repo.

## Known limitation
- No server-side automated test suite yet (static-first project).
