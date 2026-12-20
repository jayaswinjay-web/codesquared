# Security

## Controls in this codebase
- Static hosting on Cloudflare Pages with Pages Functions APIs.
- `_headers` sets COOP/COEP and basic security headers; protected routes send no-store/noindex headers.
- No secrets in frontend source.
- User-provided practice code runs in browser sandboxes/workers, and server verification runs through a Judge0-compatible execution service, not on the Pages runtime.
- JSON/content rendered with escaping in JS.
- D1 auth: PBKDF2-SHA256 password hashes (100,000 iterations, the runtime limit), hashed session tokens, HttpOnly `code2_session` cookie, per-session CSRF token, same-origin checks on unsafe requests.
- Initial superadmin provisioning requires a server-side `BOOTSTRAP_ADMIN_TOKEN` secret (at least 32 characters); the first-admin insert is conditional so concurrent sign-ups cannot both claim the role. Rotate/delete the secret after bootstrap.
- Rate limits on login/register/judge, account lockout after repeated failed logins.
- Role checks for admin/teacher/org-admin endpoints; org admins scoped to their own institution.
- Batches/awards/certificates enforce role checks: org admins manage award definitions and certify/revoke certificates; instructors can manage class-linked batches and issue/revoke awards per API rules.
- Verified judging: signed-in submissions execute against server-held test cases; only accepted verdicts update solved problems, XP, streaks and leaderboard ranks. Browser-reported progress cannot set solves/XP/streak/last-active-day.
- Audit log records for auth/admin/institution/class/batch/award/certificate/plan actions.

## SSO
- Cloudflare Access JWT verification, generic OIDC code+PKCE and Firebase Google/email token exchange are implemented.
- They only work when the corresponding environment variables/provider setup exist.
- Unconfigured providers return honest "not configured" / error responses.

## Limitations
- No email delivery/verification flow built into the repository (contact/requests rely on the configured admin email).
- No real payment processing; billing is a request/review workflow, with optional configured payment links.
- Real verification depends on the configured Judge0-compatible execution service remaining available; an optional fallback endpoint can be configured.
- Turnstile bot verification is inactive until both `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are configured.
- Production safety depends on correct Cloudflare bindings, secrets, HTTPS, and admin operation.
