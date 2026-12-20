-- Profile privacy controls: leaderboard visibility and under-18 flag.
-- Existing profiles default to visible adults; learners can opt out and
-- learners who mark themselves as minors are excluded from the public
-- leaderboard by the API query.
ALTER TABLE profiles ADD COLUMN leaderboard_visible INTEGER NOT NULL DEFAULT 1;
ALTER TABLE profiles ADD COLUMN is_minor INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_profiles_leaderboard ON profiles(leaderboard_visible, is_minor);
