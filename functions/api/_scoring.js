/* Shared scoring helpers for contests and assessments. Only accepted judge
 * submissions inside the attempt window count. */
export const DIFFICULTY_POINTS = { Beginner: 100, Easy: 100, Medium: 200, Hard: 300, Expert: 400 };

export function pointsFor(difficulty) {
  return DIFFICULTY_POINTS[difficulty] || 100;
}

export function sqlNow(date = new Date()) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function parseSqlUtc(value) {
  const s = String(value || '').trim();
  if (!s) return new Date(NaN);
  return new Date(s.replace(' ', 'T') + (s.length <= 19 ? 'Z' : ''));
}

export async function acceptedInWindow(env, userId, problemIds, startSql, endSql) {
  if (!Array.isArray(problemIds) || !problemIds.length) return new Set();
  const placeholders = problemIds.map(() => '?').join(',');
  const rows = await env.DB.prepare(
    `SELECT DISTINCT problem_id FROM submissions
     WHERE user_id = ? AND status = 'accepted' AND created_at >= ? AND created_at <= ?
       AND problem_id IN (${placeholders})`
  ).bind(userId, startSql, endSql, ...problemIds).all();
  return new Set((rows.results || []).map((r) => r.problem_id));
}

export function scoreForSolved(solvedSet, problems) {
  let score = 0;
  for (const p of problems) {
    if (solvedSet.has(p.id)) score += pointsFor(p.difficulty);
  }
  return score;
}

export function maxScoreFor(problems) {
  return problems.reduce((sum, p) => sum + pointsFor(p.difficulty), 0);
}
