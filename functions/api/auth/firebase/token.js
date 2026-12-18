/* Firebase Auth ID-token exchange.
 *
 * The client signs in with Firebase (Google popup or email/password), then
 * sends the Firebase ID token here. We verify it server-side against
 * Google's public keys, map it to a D1 user, and issue our own HttpOnly
 * session cookie. The Firebase ID token is never trusted as our session
 * token itself.
 */
import { json, bad, readJson, safeReturnTo } from '../../_utils.js';
import {
  isSameOrigin, getSettings, truthy, createSession, audit, getPublicUserById, loginRateLimit
} from '../../_auth.js';
import { verifyFirebaseIdToken, firebaseProfile, provisionSsoUser, getFirebaseConfig } from '../../_jwt.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const cfg = getFirebaseConfig(env);
  if (!cfg) return bad('Firebase sign-in is not configured on this deployment.', 503);
  if (!isSameOrigin(request)) return bad('Cross-origin request blocked.', 403);

  const body = await readJson(request);
  const idToken = String(body?.idToken || '').trim().slice(0, 4000);
  if (!idToken) return bad('Missing Firebase ID token.', 400);

  const rl = await loginRateLimit(env, request, 30, 3600);
  if (!rl.allowed) return bad('Too many sign-in attempts. Try again later.', 429, { retryAfter: rl.retryAfter });

  let claims;
  try {
    claims = await verifyFirebaseIdToken(env, idToken);
  } catch (err) {
    return bad('Firebase sign-in could not be verified: ' + (err?.message || 'invalid token'), 401);
  }

  const profile = firebaseProfile(claims);
  if (!profile.email) return bad('This Firebase account did not provide an email address.', 400);
  if (!profile.emailVerified) {
    if (profile.signInProvider === 'password') {
      return bad('Verify your email address from Firebase before signing in.', 403);
    }
    return bad('This Firebase account did not verify its email address, so it cannot be linked to an existing account.', 403);
  }

  const settings = await getSettings(env);
  const existing = await env.DB.prepare('SELECT id FROM user_identities WHERE provider = ? AND subject = ?')
    .bind(profile.provider, profile.subject).first();
  const existingByEmail = existing ? null : await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(profile.email).first();
  if (!existing && !existingByEmail && !truthy(settings.signup_enabled)) {
    return bad('Public sign-up is disabled. Use an invitation or ask an administrator for access.', 403);
  }

  try {
    const result = await provisionSsoUser(env, profile);
    const user = await getPublicUserById(env, result.user.id);
    const session = await createSession(env, request, result.user.id);
    await audit(env, request, user, 'auth.sso_login', {
      targetType: 'user', targetId: user.id, institutionId: user.institution ? user.institution.id : null,
      details: { provider: 'firebase', signInProvider: profile.signInProvider, created: result.created, linked: result.linked }
    });

    let syncMerged = null;
    if (body?.guestProgress) {
      // Guest progress stays client-side; the client posts it to /api/progress
      // after the session cookie is set (same flow as email/password sign-in).
      syncMerged = body.guestProgress;
    }

    return json({
      ok: true,
      user,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      created: result.created,
      linked: result.linked,
      guestProgressSynced: !!syncMerged
    }, 200, { 'Set-Cookie': session.cookie });
  } catch (err) {
    const status = Number(err?.status) || 500;
    return bad(err?.message || 'Could not complete Firebase sign-in.', status >= 400 && status < 600 ? status : 500);
  }
}