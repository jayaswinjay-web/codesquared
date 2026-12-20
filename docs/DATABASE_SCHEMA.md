# Database Schema (D1)

Migrations live in `migrations/`:
- `0001_init.sql` — base users/sessions/profiles/progress/submissions
- `0002_enterprise_auth.sql` — institutions, roles/status fields, hashed sessions, classes/rosters, assignments, invites, audit logs, SSO state, plan requests, settings, rate limits

## Core tables
- `users` — account identity, role, status, institution_id, login lockout fields
- `sessions` — hashed session id, csrf_token, expiry, IP/user agent
- `profiles` — user profile fields
- `progress` — solved/bookmarks/activity/XP/streak JSON/state
- `submissions` — user submission records
- `institutions` — name/slug/plan/status/seats/SSO flags
- `institution_domains` — claimed email domains
- `classes` / `class_members` — teacher classes and student roster
- `assignments` — class or institution assignments (problem IDs JSON)
- `invites` — hashed invitation token, role, expiry/use state
- `plan_requests` — pricing/contact upgrade requests
- `audit_logs` — admin/auth/institution/class actions
- `settings` — platform toggles (signup, invite-only, leaderboard, domain auto-join)
- `sso_states` — OIDC state/nonce/PKCE verifier
- `rate_limits` — fixed-window counters
- `user_identities` — SSO provider subject links

## Notes
- Passwords are stored as PBKDF2-SHA256 hashes (Web Crypto).
- Session cookies store a random token; DB stores SHA-256 hash.
- SQLite/D1 foreign keys are enabled by migration.
- Deleting a class cascades to class members and class assignments.
- Plan/institution limits are enforced in API handlers.

## Contact requests (`migrations/0006_contact_requests.sql`)

`contact_requests` stores public contact-form submissions (`id`, optional `user_id`, `name`, `email`, `role`, `plan`, `institution_size`, `message`, `status` new/read/archived, `ip`, `user_agent`, timestamps). Only platform superadmins can list or update them via `/api/admin/contact-requests`; no automatic email is sent.
