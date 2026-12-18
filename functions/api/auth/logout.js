import { json, bad, sessionCookie } from '../_utils.js';
import { getSessionUser, checkCsrf, revokeSessionByRequest, audit } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  const user = await getSessionUser(env, request);
  if (user) {
    if (!checkCsrf(request, user)) return bad('Request blocked: invalid origin or CSRF token.', 403);
    await revokeSessionByRequest(env, request);
    await audit(env, request, user, 'auth.logout', { targetType: 'user', targetId: user.id });
  }
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}
