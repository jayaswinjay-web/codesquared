import { getSessionUser } from '../api/_auth.js';

/* Practice problems require a signed-in account so progress and awards can be
 * linked to a real learner record rather than only this device. */
export async function onRequest(context) {
  const { request, env, next } = context;
  const user = await getSessionUser(env, request);
  if (!user) {
    const url = new URL(request.url);
    return Response.redirect(new URL('/login?next=' + encodeURIComponent(url.pathname + url.search), url.origin), 302);
  }
  return next();
}
