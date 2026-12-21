-- Student (India) verification: signed upload links, private ID storage and
-- manual review metadata. Raw tokens are never stored; only SHA-256 hashes.

CREATE TABLE IF NOT EXISTS student_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id TEXT REFERENCES plan_requests(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending_upload',
  object_key TEXT,
  uploaded_at TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  reason_code TEXT,
  verified_until TEXT,
  purge_after TEXT,
  purged_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_student_verifications_user
  ON student_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_student_verifications_status
  ON student_verifications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_verifications_purge
  ON student_verifications(purge_after) WHERE purge_after IS NOT NULL AND purged_at IS NULL;

CREATE TABLE IF NOT EXISTS student_upload_tokens (
  id TEXT PRIMARY KEY,
  verification_id TEXT NOT NULL REFERENCES student_verifications(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_student_upload_tokens_verification
  ON student_upload_tokens(verification_id);

CREATE TABLE IF NOT EXISTS student_view_tokens (
  id TEXT PRIMARY KEY,
  verification_id TEXT NOT NULL REFERENCES student_verifications(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_student_view_tokens_verification
  ON student_view_tokens(verification_id);
