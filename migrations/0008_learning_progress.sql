-- Learning progress sync: private per-problem notes and lessons marked read.
-- Solved problems, XP and streaks remain server-authoritative (only accepted
-- judge verdicts update them); these two fields are personal study data.
ALTER TABLE progress ADD COLUMN notes_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE progress ADD COLUMN lessons_json TEXT NOT NULL DEFAULT '[]';
