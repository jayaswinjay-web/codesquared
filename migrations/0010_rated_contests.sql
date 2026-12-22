-- Server-backed rated weekly practice contests. Scores are computed from
-- accepted judge submissions made during the learner's one 45-minute attempt.
CREATE TABLE IF NOT EXISTS contest_ratings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL DEFAULT 1200,
  peak_rating INTEGER NOT NULL DEFAULT 1200,
  contests_played INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contest_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contest_key TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  finished_at TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  solved_count INTEGER NOT NULL DEFAULT 0,
  rating_before INTEGER,
  rating_after INTEGER,
  rating_delta INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, contest_key)
);
CREATE INDEX IF NOT EXISTS idx_contest_attempts_key ON contest_attempts(contest_key, score DESC);
CREATE INDEX IF NOT EXISTS idx_contest_attempts_user ON contest_attempts(user_id, created_at DESC);
