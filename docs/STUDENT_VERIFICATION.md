# Student (India) verification

Status: **implemented**. Student (India) plan requests can be reviewed through
a one-time upload link, private ID storage and a manual decision. No ID
document is ever requested or accepted by email, and this does not change the
plan price or add automatic billing.

## Rules

- This offer is for students in India only, with a valid student ID.
- **Email attachments are never accepted.** The contact form and plan request
  form ask for no ID documents. Any ID document received by email is deleted
  without review and the requester is pointed to the upload flow.
- Collect only what is needed to decide eligibility. Do not ask for date of
  birth, address, phone number, marks or a full national ID number when a
  student card is enough.
- The same account has one verification record. An approved or rejected
  decision is final; `needs_more_info` can be followed by a new one-time link
  after review. The previous ID is deleted before that link is issued.

## Flow

1. **Request** — a signed-in student submits the Student (India) plan request
   (`POST /api/plans/request`). It is stored in `plan_requests` with status
   `pending`. No document is attached.
2. **One-time upload link** — a superadmin opens the Student IDs admin tab and
   creates a single-use token bound to the request and the account. The token
   is random, stored as a SHA-256 hash, expires after 48 hours, and is shared
   in-product as `/student-verification?token=...`. No email is sent.
3. **Upload** — the signed-in applicant opens the link and uploads one current
   student ID (JPEG, PNG, WebP or PDF, maximum 5 MB). The server checks MIME
   type and magic bytes, stores the bytes in the private `STUDENT_IDS` KV
   namespace under a random key, and never logs the file contents.
4. **Manual review** — a superadmin opens the Student IDs tab and requests a
   short-lived view link (5 minutes, one use, audit logged). The reviewer
   checks the institution, student name or photo, and validity date, then
   records `approved`, `rejected` or `needs_more_info` with a reason code. No
   automated ID recognition is used.
5. **Decision** — approval records a one-year verification date and approves
   the plan request. Rejection or `needs_more_info` records the reason and
   rejects the plan request. Nothing is charged automatically.
6. **Purge** — the ID document is deleted 30 days after the decision, or
   immediately when the reviewer chooses "Purge now". Expired records are also
   purged when a verification list or status request runs. Only decision
   metadata is retained: reviewer, timestamps, status, reason code and
   verification expiry.

## Retention

The ID document is deleted within 30 days of a decision. A reviewer can purge
it sooner, and a `needs_more_info` re-upload purges it before issuing the new
link. Decision metadata is retained without the document or its object key.

## Data model

- `student_verifications`: `id`, `user_id`, `request_id`, `status`
  (`pending_upload`, `pending_review`, `approved`, `rejected`, `needs_more_info`),
  `object_key`, `uploaded_at`, `reviewed_by`, `reviewed_at`, `reason_code`,
  `verified_until`, `purge_after`, `purged_at`.
- `student_upload_tokens` and `student_view_tokens`: `id`, `verification_id`,
  `token_hash`, `expires_at`, `used_at`, `created_by`. Raw tokens are never
  stored.

Migration: `migrations/0007_student_verification.sql`.

## Security and abuse controls

- Upload and review APIs are same-origin and session-backed; unsafe methods
  require CSRF. Uploads are rate-limited per account/IP.
- Only `POST` accepts uploads. Documents are served only through short-lived
  audited admin links and never from a public asset path.
- Review endpoints require the superadmin role and audit every link creation,
  view, decision and purge event.
- An applicant cannot see another applicant's upload or decision. ID documents
  are never placed in public assets, analytics or logs.

## Copy and configuration

- The pricing FAQ describes the secure upload + manual review flow and says not
  to send ID documents by email.
- The privacy policy names the private `STUDENT_IDS` KV namespace, reviewer
  access, the 30-day purge window and the available manual purge.
- The private namespace is bound in `wrangler.toml`. It has no public URL and
  no permanent object link.
- Institution email-domain auto-join is not used as a substitute for an ID
  upload.

## Owner defaults to review

- Verification validity is one year (the design's recommended default).
- One ID document is accepted for both sides of a student card.
- Accepted files: JPEG, PNG, WebP or PDF, up to 5 MB.
