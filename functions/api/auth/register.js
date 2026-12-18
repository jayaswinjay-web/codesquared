import {
  json, bad, readJson, uid, cleanUsername, cleanEmail, cleanDisplayName, normalizeRole,
  hashPassword, passwordPolicyError, sha256Hex, constantTimeEqual
} from '../_utils.js';
import {
  isSameOrigin, verifyTurnstile, registerRateLimit, getSettings, truthy, checkSeatAvailable,
  getInstitution, createSession, audit, getPublicUserById, findInstitutionByEmailDomain
} from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!isSameOrigin(request)) return bad('Cross-origin request blocked.', 403);
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const rl = await registerRateLimit(env, request, 20, 3600);
  if (!rl.allowed) return bad('Too many sign-up attempts. Try again later.', 429, { retryAfter: rl.retryAfter });

  const turnstile = await verifyTurnstile(env, request, body.turnstileToken);
  if (!turnstile.ok) return bad(turnstile.error, 400);

  const username = cleanUsername(body.username);
  const email = cleanEmail(body.email);
  const displayName = cleanDisplayName(body.displayName, username);
  const password = String(body.password || '');
  let inviteCode = String(body.inviteCode || '').trim().slice(0, 200);
  if (inviteCode.includes('invite=')) {
    try { inviteCode = new URLSearchParams(inviteCode.split('?')[1] || '').get('invite') || inviteCode; } catch (_) {}
  }

  if (username.length < 3) return bad('Username must be at least 3 characters (letters, numbers, underscore).');
  if (!email) return bad('A valid email address is required.');
  const policyErr = passwordPolicyError(password, username, email);
  if (policyErr) return bad(policyErr);

  const settings = await getSettings(env);
  const signupEnabled = truthy(settings.signup_enabled);
  const requireInvite = truthy(settings.signup_require_invite);

  // The first platform administrator must be provisioned with a server-side secret.
  // The conditional INSERT below makes this one-time bootstrap race-safe.
  if (bootstrap) {
    const expectedToken = String(env.BOOTSTRAP_ADMIN_TOKEN || '');
    const suppliedToken = String(body.bootstrapToken || '');
    if (expectedToken.length < 32) {
      return bad('Initial administrator provisioning is not configured. Set a strong BOOTSTRAP_ADMIN_TOKEN secret in Cloudflare Pages before creating the first account.', 503);
    }
    if (!constantTimeEqual(suppliedToken, expectedToken)) {
      return bad('A valid initial administrator setup token is required to create the first platform administrator.', 403);
    }
  }

  let invite = null;
  if (inviteCode) {
    const tokenHash = await sha256Hex(inviteCode);
    invite = await env.DB.prepare(
      "SELECT * FROM invites WHERE token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')"
    ).bind(tokenHash).first();
    if (!invite) return bad('This invitation code is invalid, used, or expired.', 400);
    if (invite.email && invite.email !== email) return bad('This invitation was issued for a different email address.', 403);
  }
  if (!bootstrap && !signupEnabled && !invite) {
    return bad('Public sign-up is disabled. Use an invitation link or sign in with SSO.', 403);
  }
  if (!bootstrap && requireInvite && !invite) {
    return bad('Sign-up requires an invitation code on this deployment.', 403);
  }

  const existingName = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
  if (existingName) return bad('Username already exists.', 409);
  const existingEmail = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existingEmail) return bad('An account with this email already exists.', 409);

  let institution = null;
  if (invite) {
    institution = await getInstitution(env, invite.institution_id);
    if (!institution) return bad('The institution for this invitation no longer exists.', 400);
    if (institution.status !== 'active') return bad('This institution is suspended.', 403);
    if (institution.sso_required) {
      return bad('This organization requires SSO sign-in. Continue with Cloudflare Access or enterprise SSO instead of creating a password.', 403);
    }
    const seat = await checkSeatAvailable(env, institution);
    if (!seat.ok) return bad(seat.error, 409);
  }

  const superRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin'").first();
  const bootstrap = Number(superRow?.n || 0) === 0;
  let role = 'student';
  let institutionId = null;
  let joinedByDomain = false;
  if (bootstrap) {
    role = 'superadmin';
  } else if (invite) {
    role = normalizeRole(invite.role);
    if (role === 'superadmin') role = 'student';
    institutionId = institution.id;
  } else if (truthy(settings.allow_domain_autojoin)) {
    // Domain auto-join: new accounts with a verified email at a claimed domain join that institution.
    const domainInst = await findInstitutionByEmailDomain(env, email);
    if (domainInst) {
      const seat = await checkSeatAvailable(env, domainInst);
      if (seat.ok) {
        institutionId = domainInst.id;
        role = 'student';
        joinedByDomain = true;
      }
    }
  }

  const id = uid();
  const { salt, hash } = await hashPassword(password);
  try {
    const insert = bootstrap
      ? env.DB.prepare(
          `INSERT INTO users (id, username, display_name, email, password_salt, password_hash, role, institution_id, status, last_login_at, password_updated_at, updated_at)
           SELECT ?,?,?,?,?,?,'superadmin',?,'active',datetime('now'),datetime('now'),datetime('now')
           WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'superadmin')`
        ).bind(id, username, displayName, email, salt, hash, institutionId)
      : env.DB.prepare(
          `INSERT INTO users (id, username, display_name, email, password_salt, password_hash, role, institution_id, status, last_login_at, password_updated_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?, 'active', datetime('now'), datetime('now'), datetime('now'))`
        ).bind(id, username, displayName, email, salt, hash, role, institutionId);
    const inserted = await insert.run();
    if (bootstrap && Number(inserted.meta?.changes || 0) !== 1) {
      return bad('Initial administrator setup has already been completed. Sign in instead.', 409);
    }
  } catch (err) {
    const msg = String(err?.message || '');
    if (/UNIQUE|constraint/i.test(msg)) {
      return bad(/email/i.test(msg) ? 'An account with this email already exists.' : 'Username already exists.', 409);
    }
    return bad('Could not create the account. Please try again.', 500);
  }
  try {
    await env.DB.prepare('INSERT INTO profiles (user_id, bio) VALUES (?, ?)').bind(id, '').run();
    await env.DB.prepare('INSERT INTO progress (user_id) VALUES (?)').bind(id).run();
  } catch (_) { /* profile/progress rows are created on demand by other endpoints */ }

  if (invite) {
    const used = await env.DB.prepare(
      "UPDATE invites SET used_at = datetime('now'), used_by = ? WHERE id = ? AND used_at IS NULL"
    ).bind(id, invite.id).run();
    if (!used.meta?.changes) {
      await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run().catch(() => {});
      await env.DB.prepare('DELETE FROM profiles WHERE user_id = ?').bind(id).run().catch(() => {});
      await env.DB.prepare('DELETE FROM progress WHERE user_id = ?').bind(id).run().catch(() => {});
      return bad('This invitation code was just used. Ask for a new invitation.', 409);
    }
  }

  const session = await createSession(env, request, id);
  const user = await getPublicUserById(env, id);
  await audit(env, request, user, 'auth.register', {
    targetType: 'user', targetId: id, institutionId,
    details: { role, viaInvite: !!invite, joinedByDomain, bootstrap }
  });
  if (joinedByDomain) {
    await audit(env, request, user, 'institution.joined', {
      targetType: 'institution', targetId: institutionId, institutionId,
      details: { via: 'email_domain_autojoin' }
    });
  }

  return json({
    ok: true,
    user,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    bootstrap
  }, 201, { 'Set-Cookie': session.cookie });
}
