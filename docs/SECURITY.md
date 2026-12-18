# Security

## Controls in this codebase
- Static hosting on Cloudflare Pages.
- `_headers` sets COOP/COEP and basic security headers.
- No secrets in frontend source.
- No server-side code execution of arbitrary native binaries.
- User-provided code runs in browser sandboxes/workers (WASM/JS runtimes).
- JSON/content rendered with escaping in JS.
- D1 auth (when configured): PBKDF2-SHA256 password hashes, hashed session tokens, HttpOnly session cookie, per-session CSRF token, same-origin checks on unsafe requests.
- Rate limits on login/register, account lockout after repeated failed logins.
- Role checks for admin/teacher/student endpoints; org admins scoped to own institution.
- Audit log records for auth/admin/institution/class/plan actions.

## SSO
- Cloudflare Access JWT verification and generic OIDC code+PKCE are implemented.
- They only work when the corresponding environment variables/provider setup exist.
- Unconfigured providers return honest "not configured" / error responses.

## Limitations
- No email delivery/verification flow.
- No real payments.
- No server-verified hidden judging / anti-cheat.
- Static guest mode has no real account authentication.
- Production safety depends on correct Cloudflare bindings, secrets, HTTPS, and admin operation.
