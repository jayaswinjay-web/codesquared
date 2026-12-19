import { getCookie, cleanEmail } from '../../_utils.js';
import { createSession, audit } from '../../_auth.js';
import { getCloudflareAccessConfig, verifyCloudflareAccessToken, provisionSsoUser } from '../../_jwt.js';
import { safeReturnTo } from '../../_utils.js';

function fail(message) {
  return new Response(null, {
    status: 302,
    headers: { Location: '/login?sso_error=' + encodeURIComponent(message.slice(0, 300)), 'Cache-Control': 'no-store' }
  });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return fail('Database is not configured.');
  const cfg = getCloudflareAccessConfig(env);
  if (!cfg) {
    return fail('Enterprise single sign-on is not enabled for this organization.');
  }
  const url = new URL(request.url);
  const returnTo = safeReturnTo(url.searchParams.get('return_to'), '/profile');
  const token = request.headers.get('Cf-Access-Jwt-Assertion') || getCookie(request, 'CF_Authorization') || '';
  if (!token) {
    return fail('Single sign-on did not receive an authenticated session. Try again from the sign-in page.');
  }
  let payload;
  try {
    payload = await verifyCloudflareAccessToken(env, token);
  } catch (err) {
    return fail('Single sign-on could not be verified. Try again.');
  }
  const email = cleanEmail(payload.email);
  if (!email) return fail('Single sign-on did not return an email address for this identity.');
  try {
    const result = await provisionSsoUser(env, {
      provider: 'cloudflare_access',
      subject: String(payload.sub || email),
      email,
      name: payload.name || payload.common_name || email,
      emailVerified: true
    });
    const session = await createSession(env, request, result.user.id);
    await audit(env, request, result.user, 'auth.sso_login', {
      targetType: 'user', targetId: result.user.id, institutionId: result.user.institutionId,
      details: { provider: 'cloudflare_access', created: result.created, linked: result.linked, joinedInstitution: result.joinedInstitution }
    });
    return new Response(null, {
      status: 302,
      headers: { Location: returnTo, 'Set-Cookie': session.cookie, 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    return fail(err?.message || 'Could not complete single sign-on.');
  }
}
