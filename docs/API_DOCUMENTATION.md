# API Documentation

## Public config
- `GET /api/auth/config` — auth/SSO/turnstile/signup flags
- `GET /api/preview/problems` — public list metadata (id, title, difficulty, topics, supportedLanguages) for the home preview and Compete page; full problem data remains signed-in only
- `GET /api/plans` — plan catalog + configured payment links

## Auth
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/me`
- `POST /api/auth/change-password`
- `GET/DELETE /api/auth/sessions`
- `GET /api/auth/sso/cloudflare` (Cloudflare Access; requires config)
- `GET /api/auth/sso/oidc/start` + `/callback` (OIDC; requires config)

## User data
- `GET/POST /api/profile`
- `GET/POST /api/progress` — solved, bookmarks, activity, personal notes (`notes` keyed by `pNNN`, empty string deletes; max 500 notes × 4,000 chars) and lesson reads (`lessons` array of `lNN`/`lNNN` IDs, max 400, replaces the list when supplied). Browser-posted solved/XP/streak/last-active values are ignored; only accepted `/api/judge` verdicts update them.
- `GET/POST /api/submissions` — GET returns the signed-in user's 100 most recent submission records; POST records non-judge attempt statuses.
- `GET /api/leaderboard`
- `GET /api/account/export` — exports profile, progress (including notes and lessons), submissions, memberships, classes taught, SSO identities and plan requests.

## Plans
- `POST /api/plans/request`

## Institution / teacher / student
- `GET /api/institution/overview`
- `GET /api/institution/members`
- `GET/POST /api/institution/assignments`
- `PATCH/POST/DELETE /api/institution/assignments/:id`
- `POST /api/institution/join` (invite code)
- `GET /api/student/overview`
- `POST /api/student/join` (class join code)
- `GET /api/teacher/overview`
- `GET/POST /api/teacher/classes`
- `GET/PATCH/POST/DELETE /api/teacher/classes/:id`

## Admin
- `GET /api/admin/overview`
- `GET/POST /api/admin/institutions`, `GET/PATCH/DELETE /api/admin/institutions/:id`
- `GET/PATCH /api/admin/users`, `GET/PATCH /api/admin/users/:id`
- `GET/POST /api/admin/invites`, `DELETE /api/admin/invites/:id`
- `GET /api/admin/plan-requests`, `PATCH /api/admin/plan-requests/:id`
- `GET /api/admin/audit`
- `GET/PATCH /api/admin/settings`

All unsafe endpoints require same-origin + CSRF token (session-authenticated).
