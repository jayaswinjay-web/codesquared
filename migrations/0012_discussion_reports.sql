-- Discussion/solution reports for superadmin moderation.
-- A report stores a snapshot of the post at report time so moderation history
-- remains readable even after the post is deleted.
CREATE TABLE IF NOT EXISTS problem_post_reports (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  problem_id TEXT NOT NULL DEFAULT '',
  reporter_user_id TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  post_kind TEXT NOT NULL DEFAULT 'discussion',
  post_title TEXT NOT NULL DEFAULT '',
  post_excerpt TEXT NOT NULL DEFAULT '',
  post_author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(post_id, reporter_user_id)
);

CREATE INDEX IF NOT EXISTS idx_problem_post_reports_status ON problem_post_reports(status, created_at);
CREATE INDEX IF NOT EXISTS idx_problem_post_reports_post ON problem_post_reports(post_id);
