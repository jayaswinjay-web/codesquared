-- Server-verified judging records. A submission is only marked accepted after
-- the execution service ran every test case for the problem and all matched.

ALTER TABLE submissions ADD COLUMN verdict TEXT;
ALTER TABLE submissions ADD COLUMN passed_tests INTEGER;
ALTER TABLE submissions ADD COLUMN total_tests INTEGER;
ALTER TABLE submissions ADD COLUMN runtime_ms INTEGER;

CREATE INDEX IF NOT EXISTS idx_submissions_user_status ON submissions(user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_user_accepted ON submissions(user_id, problem_id) WHERE status = 'accepted';
