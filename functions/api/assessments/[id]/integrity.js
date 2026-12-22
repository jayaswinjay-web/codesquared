import { json, bad } from '../../_utils.js';
import { requireUser } from '../../_auth.js';
import { parseJsonArraySafe, canManageAssessment } from '../../_assessments.js';
import { findSimilarPairs } from '../../_integrity.js';

/* Staff-only integrity check for an assessment's attempts. Flags pairs of
 * learners whose accepted in-window submissions for the same problem have a
 * high token-shingle similarity for manual review. */
export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const id = String(params.id || '').trim();
  const assessment = await env.DB.prepare('SELECT * FROM assessments WHERE id = ?').bind(id).first();
  if (!assessment) return bad('Assessment not found.', 404);
  if (!canManageAssessment(auth.user, assessment)) {
    return bad('You do not have permission to review this assessment.', 403);
  }
  const problemIds = parseJsonArraySafe(assessment.problem_ids_json);
  const attempts = await env.DB.prepare(
    `SELECT aa.*, u.username FROM assessment_attempts aa JOIN users u ON u.id = aa.user_id
     WHERE aa.assessment_id = ? ORDER BY aa.started_at ASC LIMIT 200`
  ).bind(id).all();
  const entries = [];
  for (const attempt of attempts.results || []) {
    if (!problemIds.length) continue;
    const placeholders = problemIds.map(() => '?').join(',');
    const subs = await env.DB.prepare(
      `SELECT problem_id, code FROM submissions
       WHERE user_id = ? AND status = 'accepted' AND code IS NOT NULL
         AND created_at >= ? AND created_at <= ? AND problem_id IN (${placeholders})
       ORDER BY created_at DESC`
    ).bind(attempt.user_id, attempt.started_at, attempt.ends_at, ...problemIds).all();
    const seen = new Set();
    for (const s of subs.results || []) {
      if (seen.has(s.problem_id)) continue;
      seen.add(s.problem_id);
      entries.push({ userId: attempt.user_id, username: attempt.username, problemId: s.problem_id, code: s.code });
    }
  }
  const pairs = findSimilarPairs(entries, { threshold: 0.82, maxPairs: 100 });
  return json({
    ok: true,
    assessmentId: id,
    attemptsChecked: (attempts.results || []).length,
    submissionsChecked: entries.length,
    pairs,
    note: 'Similarity flags copied or near-identical source code for manual review; it is not proof of misconduct.'
  });
}
