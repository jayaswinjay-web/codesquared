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
- `GET/POST /api/progress`
- `GET/POST /api/submissions`
- `GET /api/leaderboard`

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
