import { getCookie, constantTimeEqual, safeReturnTo, clearSsoStateCookie, cleanEmail, cleanDisplayName } from '../../../_utils.js';
import { createSession, audit } from '../../../_auth.js';
import { getOidcConfig, getOidcDiscovery, verifyWithJwks, provisionSsoUser } from '../../../_jwt.js';

function fail(message) {
  return new Response(null, {
    status: 302,
    headers: { Location: '/login?sso_error=' + encodeURIComponent(message.slice(0, 300)), 'Cache-Control': 'no-store' }
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return fail('Database is not configured.');
  const cfg = getOidcConfig(env);
  if (!cfg) return fail('Enterprise SSO (OIDC) is not configured.');

  const url = new URL(request.url);
  if (url.searchParams.get('error')) {
    return fail('SSO provider returned an error: ' + (url.searchParams.get('error_description') || url.searchParams.get('error')));
  }
  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const cookieState = getCookie(request, 'code2_sso_state');
  if (!code || !state) return fail('SSO callback is missing the authorization code or state.');
  if (!cookieState || !constantTimeEqual(cookieState, state)) return fail('SSO state did not match this browser session. Please try again.');

  const row = await env.DB.prepare(
    "SELECT * FROM sso_states WHERE state = ? AND provider = 'oidc' AND expires_at > datetime('now')"
  ).bind(state).first();
  try { await env.DB.prepare('DELETE FROM sso_states WHERE state = ?').bind(state).run(); } catch (_) {}
  if (!row) return fail('SSO sign-in expired or was already used. Please try again.');
  const returnTo = safeReturnTo(row.return_to, '/profile');

  try {
    const discovery = await getOidcDiscovery(cfg.issuer);
    const redirectUri = env.OIDC_REDIRECT_URI || new URL('/api/auth/sso/oidc/callback', request.url).toString();
    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code_verifier: row.code_verifier || ''
    });
    const tokenRes = await fetch(discovery.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: form
    });
    const tokens = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokens.id_token) {
      const detail = tokens.error_description || tokens.error || ('HTTP ' + tokenRes.status);
      return fail('SSO token exchange failed: ' + String(detail).slice(0, 180));
    }

    let claims = await verifyWithJwks(tokens.id_token, {
      jwksUri: discovery.jwks_uri,
      issuer: discovery.issuer || cfg.issuer,
      audience: cfg.clientId,
      nonce: row.nonce,
      allowedAlgs: ['RS256', 'RS384', 'RS512', 'ES256', 'ES384']
    });

    if (!claims.email && tokens.access_token && discovery.userinfo_endpoint) {
      try {
        const uiRes = await fetch(discovery.userinfo_endpoint, { headers: { authorization: 'Bearer ' + tokens.access_token, accept: 'application/json' } });
        if (uiRes.ok) {
          const info = await uiRes.json();
          if (info.sub && claims.sub && String(info.sub) !== String(claims.sub)) throw new Error('Userinfo subject mismatch.');
          claims = { ...claims, email: info.email || claims.email, email_verified: info.email_verified ?? claims.email_verified, name: info.name || claims.name };
        }
      } catch (_) { /* fall through to missing-email error below */ }
    }

    const email = cleanEmail(claims.email);
    if (!email) return fail('The SSO provider did not return an email address. Ask your administrator to release the email claim.');
    const emailVerified = claims.email_verified === true || env.OIDC_TRUST_EMAIL === 'true' || env.OIDC_TRUST_EMAIL === '1';
    const result = await provisionSsoUser(env, {
      provider: 'oidc',
      subject: String(claims.sub || ''),
      email,
      name: claims.name || claims.preferred_username || cleanDisplayName('', email.split('@')[0]),
      emailVerified
    });
    const session = await createSession(env, request, result.user.id);
    await audit(env, request, result.user, 'auth.sso_login', {
      targetType: 'user', targetId: result.user.id, institutionId: result.user.institutionId,
      details: { provider: 'oidc', issuer: cfg.issuer, created: result.created, linked: result.linked, joinedInstitution: result.joinedInstitution }
    });
    const headers = new Headers({ Location: returnTo, 'Cache-Control': 'no-store' });
    headers.append('Set-Cookie', session.cookie);
    headers.append('Set-Cookie', clearSsoStateCookie());
    return new Response(null, { status: 302, headers });
  } catch (err) {
    return fail(err?.message || 'Could not complete SSO sign-in.');
  }
}
