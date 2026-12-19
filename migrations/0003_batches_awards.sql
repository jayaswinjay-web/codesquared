-- Batches (cohorts), medals/honours/awards and issued certificates.
-- Data here is explicitly issued by an administrator or derived from
-- account progress that the learner has synced. No external services.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  end_date TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(institution_id, code)
);
CREATE INDEX IF NOT EXISTS idx_batches_institution ON batches(institution_id);
CREATE INDEX IF NOT EXISTS idx_batches_class ON batches(class_id);

CREATE TABLE IF NOT EXISTS batch_members (
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'student',
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (batch_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_batch_members_user ON batch_members(user_id);

CREATE TABLE IF NOT EXISTS award_definitions (
  id TEXT PRIMARY KEY,
  institution_id TEXT REFERENCES institutions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'award',
  tier TEXT NOT NULL DEFAULT 'bronze',
  criteria_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_award_defs_code_global
  ON award_definitions(code) WHERE institution_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_award_defs_code_inst
  ON award_definitions(institution_id, code) WHERE institution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_award_defs_institution ON award_definitions(institution_id);

CREATE TABLE IF NOT EXISTS awards (
  id TEXT PRIMARY KEY,
  definition_id TEXT NOT NULL REFERENCES award_definitions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id TEXT REFERENCES institutions(id) ON DELETE SET NULL,
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  issued_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  evidence_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_awards_user ON awards(user_id, status, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_awards_institution ON awards(institution_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_awards_batch ON awards(batch_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  verification_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id TEXT REFERENCES institutions(id) ON DELETE SET NULL,
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  track_id TEXT,
  evidence_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  issued_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  issued_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT,
  revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id, status, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_certificates_institution ON certificates(institution_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_certificates_batch ON certificates(batch_id, issued_at DESC);

INSERT OR IGNORE INTO award_definitions
  (id, institution_id, code, name, description, category, tier, criteria_json, created_by)
VALUES
  ('global-first-solve', NULL, 'FIRST-SOLVE', 'First Solve', 'Synced at least one practice problem.', 'medal', 'bronze', '{"solvedMin":1}', NULL),
  ('global-ten-solve', NULL, 'TEN-SOLVE', 'Ten Problems', 'Synced at least ten practice problems.', 'medal', 'silver', '{"solvedMin":10}', NULL),
  ('global-fifty-solve', NULL, 'FIFTY-SOLVE', 'Fifty Problems', 'Synced at least fifty practice problems.', 'honour', 'gold', '{"solvedMin":50}', NULL),
  ('global-hundred-solve', NULL, 'HUNDRED-SOLVE', 'Century', 'Synced at least one hundred practice problems.', 'honour', 'platinum', '{"solvedMin":100}', NULL);
