# Database Schema (D1)

Migrations live in `migrations/`:
- `0001_init.sql` — base users/sessions/profiles/progress/submissions
- `0002_enterprise_auth.sql` — institutions, roles/status fields, hashed sessions, classes/rosters, assignments, invites, audit logs, SSO state, plan requests, settings, rate limits
- `0003_batches_awards.sql` — batches, awards and certificates
- `0004_judge.sql` — judge verdict/test columns on submissions
- `0005_privacy_and_deletion.sql` — leaderboard visibility/minor flags and deletion/transfer support
- `0006_contact_requests.sql` — contact form submissions
- `0007_student_verification.sql` — Student (India) verification records and hashed tokens
- `0008_learning_progress.sql` — `progress.notes_json` and `progress.lessons_json` for private notes and lesson-read sync
- `0009_discussions.sql` — `problem_posts` (discussion/solution posts) and `problem_post_votes` (helpful votes)
- `0010_rated_contests.sql` — `contest_ratings` and `contest_attempts` for the weekly rated practice contest
- `0011_assessments.sql` - `assessments` and `assessment_attempts` for timed staff-created assessments
- `0012_discussion_reports.sql` - `problem_post_reports` for learner reports on discussions/solutions, with a snapshot (problem id, title, excerpt, author) for superadmin moderation
- `0013_quiz_certificates.sql` - `quiz_certificates` for verifiable Quiz Sprint certificates (unique credential code, holder snapshot, score/answered, issued/revoked timestamps); public lookup via `GET /api/quiz-certificate?code=` and `/verify`

## Core tables
- `users` — account identity, role, status, institution_id, login lockout fields
- `sessions` — hashed session id, csrf_token, expiry, IP/user agent
- `profiles` — user profile fields
- `progress` — solved/bookmarks/activity/notes/lessons JSON and XP/streak state. Only accepted judge verdicts update solved, XP, streak and last-active day; notes and lesson reads are personal study data synced via `/api/progress`.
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
- `quiz_certificates` — verifiable Quiz Sprint credentials issued to signed-in learners (`verification_code` `QC-XXXX-XXXX`, holder name snapshot, score/answered counts, issued/revoked timestamps); verified publicly through `/api/quiz-certificate?code=` and `/verify`

## Notes
- `problem_posts` stores visible discussion/solution posts; `problem_post_votes` stores one helpful vote per user per post. Authors can delete their own posts; superadmins can delete any post. `problem_post_reports` stores one report per reporter per post (re-reporting reopens a dismissed report) and keeps a post snapshot after deletion; only superadmins can list or act on reports.
- `contest_attempts` enforces one attempt per user per weekly contest key; `contest_ratings` stores the learner's practice rating (starts at 1200, floor 800).
- `assessments` are created by staff (superadmin open or institution-scoped; org_admin institution-scoped; instructor own institution). `assessment_attempts` is unique per assessment and user and stores the server-computed score from accepted judge submissions inside the window.
- Passwords are stored as PBKDF2-SHA256 hashes (Web Crypto).
- Session cookies store a random token; DB stores SHA-256 hash.
- SQLite/D1 foreign keys are enabled by migration.
- Deleting a class cascades to class members and class assignments.
- Plan/institution limits are enforced in API handlers.

## Contact requests (`migrations/0006_contact_requests.sql`)

`contact_requests` stores public contact-form submissions (`id`, optional `user_id`, `name`, `email`, `role`, `plan`, `institution_size`, `message`, `status` new/read/archived, `ip`, `user_agent`, timestamps). Only platform superadmins can list or update them via `/api/admin/contact-requests`; no automatic email is sent.

## Student (India) verification (`migrations/0007_student_verification.sql`)

`student_verifications` stores one record per applicant (`user_id`, optional `request_id`, status, object key, upload/review timestamps, reviewer, reason code, verification expiry and purge state). `student_upload_tokens` and `student_view_tokens` store only SHA-256 token hashes, expiry and use timestamps. The ID document itself lives only in the private `STUDENT_IDS` KV namespace and is never written to D1; see `docs/STUDENT_VERIFICATION.md`.
