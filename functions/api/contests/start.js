import { json, bad } from '../_utils.js';
import { requireUser } from '../_auth.js';
import { contestInfo, startAttempt, getContestView } from '../_contest.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const now = new Date();
  const info = contestInfo(now);
  const end = new Date(info.endsAt.replace(' ', 'T') + 'Z');
  if (now.getTime() >= end.getTime()) return bad('This week\'s contest has ended.', 400);
  await startAttempt(env, auth.user.id, info, now);
  const view = await getContestView(env, auth.user.id, now);
  return json(view);
}
