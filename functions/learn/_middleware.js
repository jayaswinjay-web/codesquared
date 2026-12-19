import { getSessionUser } from '../api/_auth.js';

/* Learning routes require an account. The login page sends the learner back
 * to the exact lesson/track after a successful sign-in. */
export async function onRequest(context) {
  const { request, env, next } = context;
  const user = await getSessionUser(env, request);
  if (!user) {
    const url = new URL(request.url);
    const nextPath = url.pathname + url.search;
    return Response.redirect(new URL('/login?next=' + encodeURIComponent(nextPath), url.origin), 302);
  }
  return next();
}
