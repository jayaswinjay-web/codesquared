import assert from 'node:assert/strict';
import { provisionSsoUser } from '../functions/api/_jwt.js';

function countPlaceholders(sql) {
  let count = 0;
  let inString = false;
  for (let i = 0; i < sql.length; i += 1) {
    const c = sql[i];
    if (inString) {
      if (c === "'" && sql[i + 1] === "'") { i += 1; continue; }
      if (c === "'") inString = false;
      continue;
    }
    if (c === "'") { inString = true; continue; }
    if (c === '?') count += 1;
  }
  return count;
}

class FakeD1 {
  constructor() {
    this.users = [];
    this.identities = [];
    this.profiles = [];
    this.progress = [];
    this.queries = [];
  }
  prepare(sql) { return new FakeStatement(this, sql); }
  check(sql, args) {
    const expected = countPlaceholders(sql);
    if (expected !== args.length) {
      throw new Error('D1_ERROR: Wrong number of parameter bindings for SQL query. (expected ' + expected + ', got ' + args.length + ')');
    }
  }
  run(sql, args) {
    this.queries.push({ sql, args });
    const s = sql.replace(/\s+/g, ' ').trim();
    if (/^INSERT INTO users/i.test(s)) {
      const [id, username, display_name, email, password_salt, password_hash, role] = args;
      const row = { id, username, display_name, email, password_salt, password_hash, role, status: 'active', institution_id: null, created_at: '2026-12-22 00:00:00', last_login_at: null, updated_at: null };
      this.users.push(row);
      return { success: true, meta: { changes: 1 } };
    }
    if (/^INSERT INTO profiles/i.test(s)) { this.profiles.push(args); return { success: true, meta: { changes: 1 } }; }
    if (/^INSERT INTO progress/i.test(s)) { this.progress.push(args); return { success: true, meta: { changes: 1 } }; }
    if (/^INSERT INTO user_identities/i.test(s)) {
      const [id, user_id, provider, subject, email] = args;
      this.identities.push({ id, user_id, provider, subject, email });
      return { success: true, meta: { changes: 1 } };
    }
    if (/^UPDATE user_identities/i.test(s)) {
      const ident = this.identities.find((x) => x.id === args[args.length - 1] || x.user_id === args[2]);
      if (ident && /SET email = \?, last_login_at/i.test(s)) ident.email = args[0];
      return { success: true, meta: { changes: ident ? 1 : 0 } };
    }
    if (/^UPDATE users SET last_login_at/i.test(s)) {
      const u = this.users.find((x) => x.id === args[0]);
      if (u) u.last_login_at = '2026-12-22 00:00:00';
      return { success: true, meta: { changes: u ? 1 : 0 } };
    }
    if (/^UPDATE users SET email = \? WHERE id = \?/i.test(s)) {
      const u = this.users.find((x) => x.id === args[1]);
      if (u) u.email = args[0];
      return { success: true, meta: { changes: u ? 1 : 0 } };
    }
    return { success: true, meta: { changes: 1 } };
  }
  first(sql, args) {
    this.queries.push({ sql, args });
    const s = sql.replace(/\s+/g, ' ').trim();
    if (/^SELECT \* FROM user_identities WHERE provider = \? AND subject = \?/i.test(s)) {
      return this.identities.find((x) => x.provider === args[0] && x.subject === args[1]) || null;
    }
    if (/^SELECT \* FROM users WHERE email = \?/i.test(s)) return this.users.find((x) => x.email === args[0]) || null;
    if (/^SELECT \* FROM users WHERE id = \?/i.test(s)) return this.users.find((x) => x.id === args[0]) || null;
    if (/^SELECT id FROM users WHERE username = \?/i.test(s)) {
      const u = this.users.find((x) => x.username === args[0]);
      return u ? { id: u.id } : null;
    }
    if (/^SELECT i\.\* FROM institution_domains/i.test(s)) return null;
    return null;
  }
  all(sql, args) {
    this.queries.push({ sql, args });
    const s = sql.replace(/\s+/g, ' ').trim();
    if (/^SELECT key, value FROM settings/i.test(s)) return { results: [] };
    return { results: [] };
  }
}

class FakeStatement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) {
    this.db.check(this.sql, args);
    return new FakeStatement(this.db, this.sql, args);
  }
  async run() { this.db.check(this.sql, this.args); return this.db.run(this.sql, this.args); }
  async first() { this.db.check(this.sql, this.args); return this.db.first(this.sql, this.args); }
  async all() { this.db.check(this.sql, this.args); return this.db.all(this.sql, this.args); }
}

// New Firebase/SSO user: exercises the INSERT INTO users path that previously
// had 8 placeholders with only 7 bound values.
const db1 = new FakeD1();
const created = await provisionSsoUser({ DB: db1 }, {
  provider: 'firebase', subject: 'firebase-uid-1', email: 'new.learner@example.test',
  emailVerified: true, name: 'New Learner', signInProvider: 'google.com'
});
assert.equal(created.created, true, 'new SSO user should be created');
assert.equal(db1.users.length, 1, 'one user row inserted');
assert.equal(db1.users[0].status, 'active', 'new SSO user is active');
assert.equal(db1.users[0].email, 'new.learner@example.test');
assert.equal(db1.identities.length, 1, 'one identity row inserted');
assert.equal(db1.identities[0].provider, 'firebase');
const insertUserQuery = db1.queries.find((q) => /^INSERT INTO users/i.test(q.sql));
assert.ok(insertUserQuery, 'INSERT INTO users executed');
assert.equal(insertUserQuery.args.length, countPlaceholders(insertUserQuery.sql), 'bind count matches placeholders');

// Existing account by verified email: links the identity without creating a user.
const db2 = new FakeD1();
db2.users.push({ id: 'u-existing', username: 'existing', display_name: 'Existing', email: 'existing@example.test', role: 'student', status: 'active', institution_id: null });
const linked = await provisionSsoUser({ DB: db2 }, {
  provider: 'firebase', subject: 'firebase-uid-2', email: 'existing@example.test',
  emailVerified: true, name: 'Existing', signInProvider: 'google.com'
});
assert.equal(linked.created, false, 'existing user is reused');
assert.equal(linked.linked, true, 'identity is linked');
assert.equal(db2.users.length, 1, 'no duplicate user created');
assert.equal(db2.identities.length, 1, 'identity linked to existing user');

console.log('SSO provisioning tests passed');
