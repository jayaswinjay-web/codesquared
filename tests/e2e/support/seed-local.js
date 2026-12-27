#!/usr/bin/env node
'use strict';

/*
 * Seed deterministic E2E accounts and institutions into the LOCAL D1 database.
 *
 * Usage:
 *   node tests/e2e/support/seed-local.js
 *
 * Requires the local persistence directory to match the running `wrangler pages dev`
 * process. Override it with WRANGLER_PERSIST (default: .wrangler/state) and the
 * database name with E2E_D1_NAME (default: code2-db). Apply migrations 0001-0013
 * before seeding a fresh local database.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const PERSIST = process.env.WRANGLER_PERSIST || path.join(ROOT, '.wrangler', 'state');
const DB_NAME = process.env.E2E_D1_NAME || 'code2-db';
const PASSWORD = 'E2ePass123!';
const ITERATIONS = 100000;

function sqlString(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function hashPassword(password) {
  const salt = crypto.randomBytes(18).toString('base64url');
  const hash = crypto.pbkdf2Sync(password, Buffer.from(salt, 'utf8'), ITERATIONS, 32, 'sha256').toString('hex');
  return { salt, hash: `pbkdf2-sha256$${ITERATIONS}$${hash}` };
}

const accounts = [
  { id: 'e2e-superadmin', username: 'e2e_admin', name: 'E2E Platform Admin', email: 'admin@e2e.test', role: 'superadmin', inst: null },
  { id: 'e2e-free', username: 'e2e_free', name: 'E2E Free Learner', email: 'free@e2e.test', role: 'student', inst: null },
  { id: 'e2e-paid', username: 'e2e_paid', name: 'E2E Paid Learner', email: 'paid@e2e.test', role: 'student', inst: null },
  { id: 'e2e-india', username: 'e2e_india', name: 'E2E India Learner', email: 'india@e2e.test', role: 'student', inst: null },
  { id: 'e2e-hidden', username: 'e2e_hidden', name: 'E2E Hidden Learner', email: 'hidden@e2e.test', role: 'student', inst: null, leaderboardVisible: 0 },
  { id: 'e2e-minor', username: 'e2e_minor', name: 'E2E Minor Learner', email: 'minor@e2e.test', role: 'student', inst: null, isMinor: 1 },
  { id: 'e2e-privacy', username: 'e2e_privacy', name: 'E2E Privacy Learner', email: 'privacy@e2e.test', role: 'student', inst: null },
  { id: 'e2e-orgadmin', username: 'e2e_orgadmin', name: 'E2E Org Admin', email: 'orgadmin@e2e.edu', role: 'org_admin', inst: 'e2e-inst' },
  { id: 'e2e-teacher', username: 'e2e_teacher', name: 'E2E Teacher', email: 'teacher@e2e.edu', role: 'instructor', inst: 'e2e-inst' },
  { id: 'e2e-student', username: 'e2e_student', name: 'E2E Student', email: 'student@e2e.edu', role: 'student', inst: 'e2e-inst' },
  { id: 'e2e-student2', username: 'e2e_student2', name: 'E2E Student Two', email: 'student2@e2e.edu', role: 'student', inst: 'e2e-inst' },
  { id: 'e2e-other-orgadmin', username: 'e2e_other_admin', name: 'Other Org Admin', email: 'admin@other.edu', role: 'org_admin', inst: 'e2e-other' },
  { id: 'e2e-other-teacher', username: 'e2e_other_teacher', name: 'Other Teacher', email: 'teacher@other.edu', role: 'instructor', inst: 'e2e-other' },
  { id: 'e2e-other-student', username: 'e2e_other_student', name: 'Other Student', email: 'student@other.edu', role: 'student', inst: 'e2e-other' },
  { id: 'e2e-ent-orgadmin', username: 'e2e_ent_admin', name: 'E2E Enterprise Admin', email: 'admin@e2e-ent.test', role: 'org_admin', inst: 'e2e-ent' },
  { id: 'e2e-ent-teacher', username: 'e2e_ent_teacher', name: 'E2E Enterprise Teacher', email: 'teacher@e2e-ent.test', role: 'instructor', inst: 'e2e-ent' },
  { id: 'e2e-ent-student', username: 'e2e_ent_student', name: 'E2E Enterprise Student', email: 'student@e2e-ent.test', role: 'student', inst: 'e2e-ent' },
  { id: 'e2e-del-teacher-a', username: 'e2e_del_teacher_a', name: 'Delete Transfer Teacher', email: 'delteacher_a@e2e.edu', role: 'instructor', inst: 'e2e-inst' },
  { id: 'e2e-del-teacher-b', username: 'e2e_del_teacher_b', name: 'Delete Ack Teacher', email: 'delteacher_b@e2e.edu', role: 'instructor', inst: 'e2e-inst' },
  { id: 'e2e-del-ui-teacher', username: 'e2e_del_ui_teacher', name: 'Delete UI Teacher', email: 'delui@e2e.edu', role: 'instructor', inst: 'e2e-inst' },
  { id: 'e2e-del-simple', username: 'e2e_del_simple', name: 'Delete Simple Learner', email: 'delsimple@e2e.test', role: 'student', inst: null }
];

const sql = [];
sql.push('PRAGMA foreign_keys = OFF;');
// Remove previous seed data. User deletion cascades profiles/progress/sessions/memberships;
// institutions cascade classes/assignments/domains/invites.
sql.push('DELETE FROM rate_limits;');
sql.push('DELETE FROM contact_requests;');
sql.push('DELETE FROM problem_post_reports;');
sql.push('DELETE FROM problem_post_votes;');
sql.push('DELETE FROM problem_posts;');
sql.push('DELETE FROM contest_attempts;');
sql.push('DELETE FROM contest_ratings;');
sql.push('DELETE FROM assessment_attempts;');
sql.push('DELETE FROM assessments;');
sql.push("DELETE FROM submissions WHERE user_id LIKE 'e2e-%' OR id LIKE 'e2e-%';");
sql.push("DELETE FROM plan_requests WHERE user_id LIKE 'e2e-%' OR id LIKE 'e2e-%';");
sql.push("DELETE FROM audit_logs WHERE actor_user_id LIKE 'e2e-%' OR institution_id LIKE 'e2e-%';");
sql.push("DELETE FROM invites WHERE institution_id LIKE 'e2e-%';");
sql.push("DELETE FROM batches WHERE institution_id LIKE 'e2e-%';");
sql.push("DELETE FROM certificates WHERE institution_id LIKE 'e2e-%';");
sql.push("DELETE FROM quiz_certificates WHERE user_id LIKE 'e2e-%';");
sql.push("DELETE FROM assignments WHERE institution_id LIKE 'e2e-%';");
sql.push("DELETE FROM classes WHERE institution_id LIKE 'e2e-%';");
sql.push("DELETE FROM users WHERE id LIKE 'e2e-%';");
sql.push("DELETE FROM institutions WHERE id LIKE 'e2e-%';");

sql.push(`INSERT INTO institutions (id, name, slug, plan, status, seat_limit, sso_required, allow_domain_join, created_by) VALUES
  ('e2e-inst', 'E2E Institute', 'e2e-institute', 'institution', 'active', 100, 0, 1, NULL),
  ('e2e-other', 'Other E2E Institute', 'other-e2e-institute', 'institution', 'active', 100, 0, 1, NULL),
  ('e2e-ent', 'E2E Enterprise Academy', 'e2e-enterprise-academy', 'enterprise', 'active', NULL, 0, 1, NULL);`);

sql.push(`INSERT INTO institution_domains (domain, institution_id) VALUES
  ('e2e.edu', 'e2e-inst'),
  ('other.edu', 'e2e-other'),
  ('e2e-ent.test', 'e2e-ent');`);

for (const a of accounts) {
  const { salt, hash } = hashPassword(PASSWORD);
  sql.push(
    `INSERT INTO users (id, username, display_name, email, password_salt, password_hash, role, institution_id, status, last_login_at, password_updated_at, updated_at) ` +
    `VALUES (${sqlString(a.id)}, ${sqlString(a.username)}, ${sqlString(a.name)}, ${sqlString(a.email)}, ${sqlString(salt)}, ${sqlString(hash)}, ` +
    `${sqlString(a.role)}, ${a.inst ? sqlString(a.inst) : 'NULL'}, 'active', datetime('now'), datetime('now'), datetime('now'));`
  );
  sql.push(
    `INSERT OR REPLACE INTO profiles (user_id, bio, leaderboard_visible, is_minor) VALUES (` +
    `${sqlString(a.id)}, '', ${a.leaderboardVisible === 0 ? 0 : 1}, ${a.isMinor === 1 ? 1 : 0});`
  );
  sql.push(`INSERT OR REPLACE INTO progress (user_id) VALUES (${sqlString(a.id)});`);
}

sql.push(`INSERT INTO classes (id, institution_id, name, subject, description, teacher_id, join_code, status) VALUES
  ('e2e-class-1', 'e2e-inst', 'E2E Algorithms', 'Algorithms', 'Seeded class for role and IDOR tests.', 'e2e-teacher', 'E2E101', 'active'),
  ('e2e-class-other', 'e2e-other', 'Other Algorithms', 'Algorithms', 'Seeded class for another institution.', 'e2e-other-teacher', 'E2E102', 'active'),
  ('e2e-del-class-a', 'e2e-inst', 'Delete Transfer Class', 'Algorithms', 'Class used to test deletion ownership transfer.', 'e2e-del-teacher-a', 'E2EDEL1', 'active'),
  ('e2e-del-class-b', 'e2e-inst', 'Delete Acknowledge Class', 'Algorithms', 'Class used to test acknowledged deletion impact.', 'e2e-del-teacher-b', 'E2EDEL2', 'active'),
  ('e2e-del-ui-class', 'e2e-inst', 'Delete UI Class', 'Algorithms', 'Class used to test the profile deletion dialog.', 'e2e-del-ui-teacher', 'E2EDEL3', 'active');`);
sql.push(`INSERT INTO class_members (class_id, user_id, role) VALUES
  ('e2e-class-1', 'e2e-teacher', 'teacher'),
  ('e2e-class-1', 'e2e-student', 'student'),
  ('e2e-class-1', 'e2e-student2', 'student'),
  ('e2e-class-other', 'e2e-other-teacher', 'teacher'),
  ('e2e-class-other', 'e2e-other-student', 'student'),
  ('e2e-del-class-a', 'e2e-del-teacher-a', 'teacher'),
  ('e2e-del-class-a', 'e2e-student', 'student'),
  ('e2e-del-class-b', 'e2e-del-teacher-b', 'teacher'),
  ('e2e-del-class-b', 'e2e-student2', 'student'),
  ('e2e-del-ui-class', 'e2e-del-ui-teacher', 'teacher'),
  ('e2e-del-ui-class', 'e2e-student', 'student');`);

sql.push(`INSERT INTO assignments (id, institution_id, class_id, title, description, problem_ids_json, created_by) VALUES
  ('e2e-del-assignment-a', 'e2e-inst', 'e2e-del-class-a', 'Delete Transfer Assignment', 'Assignment that must survive a class transfer.', '["p001"]', 'e2e-del-teacher-a'),
  ('e2e-del-assignment-b', 'e2e-inst', 'e2e-del-class-b', 'Delete Acknowledge Assignment', 'Assignment removed with an acknowledged class deletion.', '["p001"]', 'e2e-del-teacher-b'),
  ('e2e-del-ui-assignment', 'e2e-inst', 'e2e-del-ui-class', 'Delete UI Assignment', 'Assignment shown in the deletion dialog impact.', '["p001"]', 'e2e-del-ui-teacher');`);

// Individual plan records represent the paid and student-India learner tiers.
sql.push(`INSERT INTO plan_requests (id, user_id, institution_id, requested_plan, organization_name, note, status, reviewed_by, reviewed_at) VALUES
  ('e2e-pr-paid', 'e2e-paid', NULL, 'single_user', 'Individual learner', 'Seeded approved Single User plan.', 'approved', 'e2e-superadmin', datetime('now')),
  ('e2e-pr-india', 'e2e-india', NULL, 'student_india', 'Individual learner', 'Seeded approved Student (India) plan.', 'approved', 'e2e-superadmin', datetime('now'));`);

// Verified submissions so the leaderboard has deterministic rows, including hidden/minor cases.
const accepted = [
  ['e2e-submission-1', 'e2e-student'],
  ['e2e-submission-privacy', 'e2e-privacy'],
  ['e2e-submission-hidden', 'e2e-hidden'],
  ['e2e-submission-minor', 'e2e-minor']
];
for (const [subId, userId] of accepted) {
  sql.push(`UPDATE progress SET solved_json = '{"p001":true}', xp = 10, streak = 1, last_active_day = '2026-01-01' WHERE user_id = '${userId}';`);
  sql.push(`INSERT INTO submissions (id, user_id, problem_id, lang, status, verdict, passed_tests, total_tests, created_at) VALUES
    ('${subId}', '${userId}', 'p001', 'python', 'accepted', 'Accepted', 3, 3, '2026-01-01 00:00:00');`);
}

sql.push('PRAGMA foreign_keys = ON;');

const tmp = path.join(os.tmpdir(), `codesquared-e2e-seed-${process.pid}.sql`);
fs.writeFileSync(tmp, sql.join('\n') + '\n', 'utf8');

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
// Build one shell command string (no args array) so paths with spaces work and
// Node does not emit DEP0190 for `shell: true` with arguments.
const shellQuote = (value) => process.platform === 'win32'
  ? `"${value}"`
  : `'${String(value).replace(/'/g, "'\\''")}'`;
const command = `${npx} --yes wrangler@latest d1 execute ${DB_NAME} --local --persist-to ${shellQuote(PERSIST)} --file ${shellQuote(tmp)}`;
const result = spawnSync(command, {
  cwd: ROOT,
  encoding: 'utf8',
  shell: true,
  env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' }
});
try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
if (result.error) console.error(result.error.message);
if (result.status !== 0) {
  if (result.stdout) process.stderr.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  if (/no such table/i.test(output)) {
    console.error('\nThe local D1 database is not migrated. Apply migrations 0001-0007 first:\n' +
      '  npx wrangler d1 execute code2-db --local --persist-to "<PERSIST>" --file migrations/0001_init.sql\n' +
      '  ...repeat for each file in migrations/ in order (see docs/TESTING.md).');
  }
  process.exit(result.status === null ? 1 : result.status);
}
console.log('Seeded ' + accounts.length + ' E2E accounts into local D1 (' + DB_NAME + ').');
