import { json, bad } from '../_utils.js';
import { requireUser } from '../_auth.js';
import { contestInfo, getAttemptFor, finalizeAttempt, getContestView, contestProblemsByKey } from '../_contest.js';
import { maxScoreFor } from '../_scoring.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const now = new Date();
  const info = contestInfo(now);
  const attempt = await getAttemptFor(env, auth.user.id, info.key);
  if (!attempt) return bad('Start this week\'s contest before finishing it.', 404);
  if (attempt.rating_after == null) {
    const set = contestProblemsByKey(info.key);
    await finalizeAttempt(env, attempt, { problems: set, maxScore: maxScoreFor(set) }, now);
  }
  const view = await getContestView(env, auth.user.id, now);
  return json(view);
}
