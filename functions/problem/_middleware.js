import { getSessionUser } from '../api/_auth.js';

/* Legacy /problem route uses the same requirement as /practice. */
export async function onRequest(context) {
  const { request, env, next } = context;
  const user = await getSessionUser(env, request);
  if (!user) {
    const url = new URL(request.url);
    return Response.redirect(new URL('/login?next=' + encodeURIComponent(url.pathname + url.search), url.origin), 302);
  }
  return next();
}
