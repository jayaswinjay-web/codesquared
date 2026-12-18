import { randomToken, base64UrlEncode, safeReturnTo, ssoStateCookie, uid } from '../../../_utils.js';
import { getOidcConfig, getOidcDiscovery } from '../../../_jwt.js';
import { cleanupSsoStates, sqlDate } from '../../../_auth.js';

function fail(message) {
  return new Response(null, {
    status: 302,
    headers: { Location: '/login?sso_error=' + encodeURIComponent(message.slice(0, 300)), 'Cache-Control': 'no-store' }
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return fail('Database is not configured.');
  const cfg = getOidcConfig(env);
  if (!cfg) return fail('Enterprise SSO (OIDC) is not configured. Ask an administrator to set OIDC_ISSUER, OIDC_CLIENT_ID and OIDC_CLIENT_SECRET.');
  let discovery;
  try {
    discovery = await getOidcDiscovery(cfg.issuer);
  } catch (err) {
    return fail('Could not load the OIDC provider configuration: ' + (err?.message || 'discovery failed'));
  }
  try {
    await cleanupSsoStates(env);
    const state = randomToken(24);
    const nonce = randomToken(24);
    const verifier = randomToken(48);
    const challengeBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    const challenge = base64UrlEncode(challengeBytes);
    const returnTo = safeReturnTo(new URL(request.url).searchParams.get('return_to'), '/profile');
    await env.DB.prepare(
      "INSERT INTO sso_states (state, provider, nonce, code_verifier, return_to, expires_at) VALUES (?,?,?,?,?,?)"
    ).bind(state, 'oidc', nonce, verifier, returnTo, sqlDate(10 * 60 * 1000)).run();

    const redirectUri = env.OIDC_REDIRECT_URI || new URL('/api/auth/sso/oidc/callback', request.url).toString();
    const authUrl = new URL(discovery.authorization_endpoint);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', cfg.clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', cfg.scopes.toLowerCase().includes('openid') ? cfg.scopes : 'openid ' + cfg.scopes);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('nonce', nonce);
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    if (env.OIDC_PROMPT) authUrl.searchParams.set('prompt', String(env.OIDC_PROMPT).slice(0, 30));

    return new Response(null, {
      status: 302,
      headers: { Location: authUrl.toString(), 'Set-Cookie': ssoStateCookie(state, 600), 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    return fail('Could not start SSO sign-in: ' + (err?.message || 'unexpected error'));
  }
}

export { uid };
