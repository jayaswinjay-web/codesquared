import { getSessionUser } from '../api/_auth.js';
import { json } from '../api/_utils.js';

/* Problem and lesson data is read only by signed-in learners. Other data files
 * (plans, public configuration) remain available to everyone. */
const PROTECTED = new Set(['/data/problems.json', '/data/lessons.json']);

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  if (!PROTECTED.has(url.pathname)) return next();
  const user = await getSessionUser(env, request);
  if (!user) return json({ ok: false, error: 'Sign in to open practice problems and lessons.' }, 401);
  return next();
}
