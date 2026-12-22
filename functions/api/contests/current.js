import { json, bad } from '../_utils.js';
import { getSessionUser } from '../_auth.js';
import { getContestView } from '../_contest.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const user = await getSessionUser(env, request);
  const view = await getContestView(env, user ? user.id : null, new Date());
  return json(view);
}
