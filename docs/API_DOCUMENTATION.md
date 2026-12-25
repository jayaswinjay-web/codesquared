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
- `POST /api/judge` — server-verified submission (`problemId`, `lang`, `code`); executes against the server copy of the problem tests through Judge0-compatible endpoint(s) (`JUDGE_API_URL`, optional `JUDGE_FALLBACK_URL`) with one retry and a server-side Paiza runner fallback when Judge0 fails (`JUDGE_DISABLE_PAIZA=1` opts out); rate-limited 40/10 min per user and only accepted verdicts update solves/XP/streaks.
- `GET /api/leaderboard`
- `GET /api/account/export` — exports profile, progress (including notes and lessons), submissions, memberships, classes taught, SSO identities and plan requests.

## Community
- `GET /api/discussions?problemId=p001&kind=` — list visible discussion/solution posts for a problem (signed in)
- `POST /api/discussions` — create a discussion (`kind=discussion`, body required) or shared solution (`kind=solution`, `code` and `language` required); rate-limited 20/hour per user
- `POST /api/discussions/:id` — toggle a helpful vote on a post
- `DELETE /api/discussions/:id` - delete own post; superadmin can delete any post
- `POST /api/discussions/report` - report another learner's post (`postId`, optional `reason` up to 300 chars); signed in, cannot report own post, rate-limited 20/hour per user, re-reporting reopens a dismissed report
- `GET /api/admin/discussion-reports?status=open|dismissed|actioned` - superadmin list of community reports with post snapshot/excerpt and `openCount` (org admins receive 403)
- `PATCH /api/admin/discussion-reports` - superadmin moderation action (`{ id, action: 'dismiss' | 'remove' }`); `remove` deletes the reported post and closes all open reports for it
- `POST /api/mentor` — coding mentor for a problem (`problemId`, `message`, optional `code`); returns `{ mode: 'guided' | 'ai', reply }`. Uses Workers AI/OpenAI-compatible config when present, otherwise built-in guided hints. Rate-limited 20/10 min.

## Contests (rated weekly practice)
- `GET /api/contests/current` — current week's deterministic 5-problem set, points, attempt window, optional signed-in attempt/rating, finalized standings (top 3 get Gold/Silver/Bronze badges) and top practice ratings
- `POST /api/contests/start` — start the signed-in learner's one 45-minute attempt for this week (idempotent)
- `POST /api/contests/finish` — finalize the attempt (or early finish) and apply the practice-rating change
- Rating: starts at 1200, floor 800; delta = round((score / maxScore) × 60 − 15), so zero score −15 and full score +45. Scores come only from accepted judge submissions created inside the attempt window.

## Assessments
- `GET /api/assessments` — assessments available to the signed-in user plus `managed` list for staff roles
- `POST /api/assessments` — staff (superadmin/org_admin/instructor) create a timed assessment (`title`, `description`, `problemIds` 1–20, `durationMinutes` 5–180); pass score defaults to 60% of max
- `GET /api/assessments/:id` — assessment detail, own attempt, and staff attempt results
- `POST /api/assessments/:id/start` — start the one attempt; ends after the duration
- `POST /api/assessments/:id/finish` — finalize now or on expiry; score from accepted in-window submissions
- `GET /api/assessments/:id/integrity` — staff-only token-shingle similarity check over accepted in-window submissions; flags pairs at ≥82% similarity for manual review
- `DELETE /api/assessments/:id` — archive an assessment (staff who can manage it)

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
