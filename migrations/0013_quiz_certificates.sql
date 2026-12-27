CREATE TABLE IF NOT EXISTS quiz_certificates (
  id TEXT PRIMARY KEY,
  verification_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  holder_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  answered INTEGER NOT NULL,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_reason TEXT,
  evidence_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_quiz_certificates_user ON quiz_certificates(user_id, issued_at DESC);
