import { json, bad } from '../../_utils.js';
import { requireUser } from '../../_auth.js';
import {
  parseJsonArraySafe, problemMetadata, mapAssessment, getAttemptRow,
  finalizeAssessmentAttempt, mapAttempt
} from '../../_assessments.js';
import { maxScoreFor } from '../../_scoring.js';

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const id = String(params.id || '').trim();
  const row = await env.DB.prepare('SELECT * FROM assessments WHERE id = ?').bind(id).first();
  if (!row) return bad('Assessment not found.', 404);
  const attemptRow = await getAttemptRow(env, id, auth.user.id);
  if (!attemptRow) return bad('Start the assessment before finishing it.', 404);
  const plist = problemMetadata(parseJsonArraySafe(row.problem_ids_json));
  const passScore = Number(row.pass_score || 0);
  let attempt = attemptRow;
  if (!attemptRow.finished_at) {
    attempt = await finalizeAssessmentAttempt(env, attemptRow, plist, new Date());
  }
  return json({
    ok: true,
    assessment: mapAssessment(row, { problems: plist, maxScore: maxScoreFor(plist), passScore }),
    attempt: mapAttempt(attempt, plist, passScore, { active: false })
  });
}
