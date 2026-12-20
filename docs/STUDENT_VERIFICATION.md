# Student (India) verification design

Status: **design only — not implemented yet**. This document defines how the
Student (India) discount will verify a student ID **without email
attachments**. It does not invent prices or change the current request flow.

## Goal

Give students in India the Student (India) plan price after a manual review of
proof that they are currently a student, while minimising the personal data
collected and never asking anyone to send ID documents by email.

## Rules

- This offer is for students in India only, with a valid student ID.
- **Email attachments are never accepted.** The contact form and plan request
  form ask for no ID documents. Any ID document received by email is deleted
  without review and the requester is pointed to the upload flow.
- Collect only what is needed to decide eligibility. Do not ask for date of
  birth, address, phone number, marks or a full national ID number when a
  student card is enough.
- The same account can hold at most one verification record; a rejected
  verification must be reviewed by a person before another attempt.

## Flow

1. **Request** — a signed-in applicant uses the Student (India) request/contact
   path (or a platform admin records the request on their behalf). The request
   is stored against the account (`plan_requests`, requested plan
   `student_india`, status `pending`). No documents are attached to the request.
2. **One-time upload link** — an admin (or an automated mailer once email
   delivery exists) creates a single-use upload token bound to the request and
   the applicant's account. The token is random, stored hashed, expires after a
   short window (recommended 48 hours), and is delivered in-product or through
   the admin's normal invite-sharing workflow. The upload page requires the
   applicant to be signed in to the same account.
3. **Upload** — the applicant uploads a photo or scan of a current student ID
   (accept JPEG, PNG, WebP and PDF; cap at one file and a small size such as
   5 MB). The server checks MIME type and file signature, strips or ignores
   metadata where practical, and stores the file under a random object key in
   a **private** object-storage bucket (for example Cloudflare R2 when bound to
   the deployment). The bucket is not public and has no listing or permanent
   URLs.
4. **Manual review** — an authorised platform administrator opens the request
   in the admin console. The console requests a short-lived signed URL for the
   object (recommended 5 minutes) and records the view in the audit log. The
   reviewer checks the institution name, student name or photo match with the
   account name, and the validity/expiry date, then marks the request
   `approved`, `rejected` or `needs_more_info` with a reason code. No automated
   ID recognition is required for the first version.
5. **Decision** — approval records the entitlement on the request/account and
   lets the normal plan-request approval finish. Rejection or `needs_more_info`
   notifies the applicant in-product (email only if/when delivery is
   configured) with the reason and how to appeal or retry.
6. **Purge** — the uploaded ID image is deleted from object storage after the
   decision plus a short grace period (recommended no more than 30 days after
   the decision, or sooner if the applicant deletes the upload or their
   account). Only the decision metadata is retained: reviewer, timestamps,
   status, reason code and verification expiry. A scheduled cleanup task
   enforces the purge and records it in the audit log.

## Data model (proposed, not yet migrated)

- `student_verifications`: `id`, `user_id`, `request_id`, `status`
  (`pending_upload`, `pending_review`, `approved`, `rejected`, `needs_more_info`),
  `object_key`, `uploaded_at`, `reviewed_by`, `reviewed_at`, `reason_code`,
  `verified_until`, `purge_after`, `purged_at`.
- Upload tokens: `id`, `verification_id`, `token_hash`, `expires_at`,
  `used_at`. Never store raw tokens.
- Retention: `purge_after` is set on upload and updated on decision; the purge
  job hard-deletes the object and clears `object_key` so no orphaned ID image
  remains.

## Security and abuse controls

- Upload endpoint is same-origin, rate-limited per account/IP, requires the
  account session plus the single-use token, and validates content type, magic
  bytes and size. It accepts only `POST`; uploads are never served from the
  main site origin.
- Admin review endpoints require the superadmin role (or a dedicated verifier
  permission) and audit every view, decision and purge event.
- Applicant never sees another applicant's upload or decision. ID documents
  are never placed in public assets, analytics or logs.
- Re-verification is required when `verified_until` passes (recommended yearly)
  or when the institution indicates the student has left.

## Copy requirements

- The pricing FAQ must describe this secure upload + manual review flow and
  must explicitly say not to send ID documents by email.
- The privacy policy must be updated before launch to name the private storage,
  reviewer access, retention/purge window and how to request earlier deletion.

## Open decisions

- Exact retention window after a decision (suggested default: 30 days).
- Whether a valid institutional email domain can substitute for an ID upload
  for institutions that already auto-join by domain.
- Accepted file types/size and whether one file is enough for both sides of a
  student card.
- Verification validity period before re-verification.
