-- Per-problem discussion threads and shared solutions with helpful votes.
CREATE TABLE IF NOT EXISTS problem_posts (
  id TEXT PRIMARY KEY,
  problem_id TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'discussion',
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  code TEXT,
  language TEXT,
  status TEXT NOT NULL DEFAULT 'visible',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_problem_posts_problem ON problem_posts(problem_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_problem_posts_user ON problem_posts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS problem_post_votes (
  post_id TEXT NOT NULL REFERENCES problem_posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_problem_post_votes_user ON problem_post_votes(user_id);
