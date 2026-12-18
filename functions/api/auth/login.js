import { json, bad, readJson, cleanUsername, cleanEmail, verifyPassword, hashPassword, passwordNeedsRehash } from '../_utils.js';
import {
  isSameOrigin, verifyTurnstile, loginRateLimit, createSession, audit, getPublicUserById, sqlDate, getSettings, truthy
} from '../_auth.js';

const MAX_FAILED_LOGINS = 8;
const LOCK_MINUTES = 15;

function isFutureSql(value) {
  if (!value) return false;
  const t = Date.parse(String(value).replace(' ', 'T') + 'Z');
  return Number.isFinite(t) && t > Date.now();
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!isSameOrigin(request)) return bad('Cross-origin request blocked.', 403);
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const rawId = String(body.username || body.email || body.identifier || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!rawId || !password) return bad('Username/email and password are required.');

  const rl = await loginRateLimit(env, request, rawId, 20, 600);
  if (!rl.allowed) return bad('Too many sign-in attempts. Try again later.', 429, { retryAfter: rl.retryAfter });

  const turnstile = await verifyTurnstile(env, request, body.turnstileToken);
  if (!turnstile.ok) return bad(turnstile.error, 400);

  const isEmail = rawId.includes('@');
  const lookup = isEmail ? cleanEmail(rawId) : cleanUsername(rawId);
  if (!lookup) return bad('Invalid username or password.', 401);

  const user = isEmail
    ? await env.DB.prepare(
        `SELECT u.*, i.sso_required AS institution_sso_required, i.status AS institution_status
         FROM users u LEFT JOIN institutions i ON i.id = u.institution_id WHERE u.email = ?`
      ).bind(lookup).first()
    : await env.DB.prepare(
        `SELECT u.*, i.sso_required AS institution_sso_required, i.status AS institution_status
         FROM users u LEFT JOIN institutions i ON i.id = u.institution_id WHERE u.username = ?`
      ).bind(lookup).first();

  if (!user) {
    // Equalise timing for unknown accounts.
    await verifyPassword(password, 'missing-account-salt', 'pbkdf2-sha256$210000$' + '0'.repeat(64));
    return bad('Invalid username or password.', 401);
  }

  if (user.status !== 'active') {
    return bad('This account has been disabled. Contact an administrator.', 403);
  }
  if (user.institution_status === 'suspended' && user.role !== 'superadmin') {
    return bad('Your institution has been suspended. Contact an administrator.', 403);
  }
  if (user.institution_sso_required && user.role !== 'superadmin') {
    return bad('Your organization requires SSO sign-in. Use the Cloudflare Access or enterprise SSO button.', 403);
  }
  if (isFutureSql(user.locked_until)) {
    return bad('Too many failed sign-in attempts. Try again in a few minutes or ask an administrator to unlock your account.', 429);
  }

  const ok = await verifyPassword(password, user.password_salt, user.password_hash);
  if (!ok) {
    const failures = Number(user.failed_login_count || 0) + 1;
    const lock = failures >= MAX_FAILED_LOGINS;
    if (lock) {
      await env.DB.prepare(
        "UPDATE users SET failed_login_count = 0, locked_until = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(sqlDate(LOCK_MINUTES * 60 * 1000), user.id).run();
    } else {
      await env.DB.prepare(
        "UPDATE users SET failed_login_count = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(failures, user.id).run();
    }
    await audit(env, request, {
      id: user.id, username: user.username, role: user.role, institutionId: user.institution_id
    }, 'auth.login_failed', { targetType: 'user', targetId: user.id, details: { failures, locked: lock } });
    if (lock) return bad('Too many failed sign-in attempts. This account is locked for 15 minutes.', 429);
    return bad('Invalid username or password.', 401);
  }

  // Transparently upgrade legacy 100k hashes to the current work factor.
  if (passwordNeedsRehash(user.password_hash)) {
    try {
      const rehashed = await hashPassword(password);
      await env.DB.prepare('UPDATE users SET password_salt = ?, password_hash = ?, password_updated_at = datetime(\'now\') WHERE id = ?')
        .bind(rehashed.salt, rehashed.hash, user.id).run();
    } catch (_) { /* non-fatal */ }
  }

  await env.DB.prepare(
    "UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
  ).bind(user.id).run();

  const session = await createSession(env, request, user.id);
  const publicUser = await getPublicUserById(env, user.id);
  await audit(env, request, publicUser, 'auth.login', { targetType: 'user', targetId: user.id, details: { method: 'password' } });

  return json({
    ok: true,
    user: publicUser,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt
  }, 200, { 'Set-Cookie': session.cookie });
}
