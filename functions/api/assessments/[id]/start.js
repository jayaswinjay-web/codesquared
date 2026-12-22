import { json, bad, uid } from '../../_utils.js';
import { requireUser } from '../../_auth.js';
import {
  parseJsonArraySafe, problemMetadata, canSeeAssessment, mapAssessment,
  getAttemptRow, liveOrFinalizeAttempt
} from '../../_assessments.js';
import { maxScoreFor, sqlNow } from '../../_scoring.js';

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const id = String(params.id || '').trim();
  const row = await env.DB.prepare('SELECT * FROM assessments WHERE id = ?').bind(id).first();
  if (!row) return bad('Assessment not found.', 404);
  if (!canSeeAssessment(user, row) || row.status !== 'active') return bad('This assessment is not available to your account.', 403);
  const ids = parseJsonArraySafe(row.problem_ids_json);
  const plist = problemMetadata(ids);
  const passScore = Number(row.pass_score || 0);
  const now = new Date();
  let attemptRow = await getAttemptRow(env, id, user.id);
  if (!attemptRow) {
    const attemptId = uid();
    const endsAt = new Date(now.getTime() + Number(row.duration_minutes || 45) * 60000);
    await env.DB.prepare(
      `INSERT INTO assessment_attempts (id, assessment_id, user_id, started_at, ends_at, max_score)
       VALUES (?,?,?,?,?,?)`
    ).bind(attemptId, id, user.id, sqlNow(now), sqlNow(endsAt), maxScoreFor(plist)).run();
    attemptRow = await getAttemptRow(env, id, user.id);
  }
  const attempt = await liveOrFinalizeAttempt(env, attemptRow, plist, passScore, now);
  return json({
    ok: true,
    assessment: mapAssessment(row, { problems: plist, maxScore: maxScoreFor(plist), passScore, canManage: false }),
    attempt
  });
}
