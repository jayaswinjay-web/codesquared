/* Shared helpers for timed staff-created assessments. */
import { pointsFor, sqlNow, parseSqlUtc, acceptedInWindow, scoreForSolved, maxScoreFor } from './_scoring.js';
import problems from '../../data/problems.json';

export const PROBLEM_MAP = new Map((Array.isArray(problems) ? problems : []).map((p) => [p.id, p]));
export const MIN_DURATION = 5;
export const MAX_DURATION = 180;
export const MAX_PROBLEMS = 20;

export function parseJsonArraySafe(value) {
  try {
    const v = JSON.parse(value || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function parseAssessmentProblems(input) {
  if (!Array.isArray(input)) return null;
  const out = [];
  for (const raw of input.slice(0, MAX_PROBLEMS + 1)) {
    const id = String(raw || '').trim();
    if (!PROBLEM_MAP.has(id)) return null;
    if (!out.includes(id)) out.push(id);
  }
  if (!out.length || out.length > MAX_PROBLEMS) return null;
  return out;
}

export function problemMetadata(ids) {
  return (Array.isArray(ids) ? ids : []).map((id) => {
    const p = PROBLEM_MAP.get(id);
    if (!p) return null;
    return { id: p.id, title: p.title, difficulty: p.difficulty, topics: p.topics || [], points: pointsFor(p.difficulty) };
  }).filter(Boolean);
}

export function canManageAssessment(user, assessment) {
  if (!user || !assessment) return false;
  if (user.role === 'superadmin') return true;
  if (!user.institutionId || assessment.institution_id !== user.institutionId) return false;
  if (user.role === 'org_admin') return true;
  if (user.role === 'instructor') return assessment.created_by === user.id;
  return false;
}

export function canSeeAssessment(user, assessment) {
  if (!user || !assessment) return false;
  if (canManageAssessment(user, assessment)) return true;
  if (assessment.status !== 'active') return false;
  if (!assessment.institution_id) return true;
  return !!user.institutionId && assessment.institution_id === user.institutionId;
}

export function mapAssessment(a, extra = {}) {
  const ids = parseJsonArraySafe(a.problem_ids_json);
  return {
    id: a.id,
    title: a.title,
    description: a.description || '',
    institutionId: a.institution_id || null,
    createdBy: a.created_by || null,
    problemIds: ids,
    problemCount: ids.length,
    durationMinutes: Number(a.duration_minutes || 45),
    passScore: Number(a.pass_score || 0),
    status: a.status || 'active',
    createdAt: a.created_at,
    updatedAt: a.updated_at,
    ...extra
  };
}

export function mapAttempt(row, problemsList, passScore, live) {
  if (!row) return null;
  const maxScore = live && live.maxScore != null ? live.maxScore : (Number(row.max_score) || maxScoreFor(problemsList));
  const score = live && live.score != null ? live.score : Number(row.score || 0);
  const solvedCount = live && live.solvedCount != null ? live.solvedCount : Number(row.solved_count || 0);
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    active: !row.finished_at && live && live.active === true,
    finishedAt: row.finished_at || null,
    score,
    solvedCount,
    maxScore,
    passed: !!(row.finished_at || (live && live.active === false)) && score >= Number(passScore || 0)
  };
}

export async function getAttemptRow(env, assessmentId, userId) {
  return env.DB.prepare('SELECT * FROM assessment_attempts WHERE assessment_id = ? AND user_id = ?')
    .bind(assessmentId, userId).first();
}

export async function liveOrFinalizeAttempt(env, attempt, problemsList, passScore, now = new Date()) {
  if (!attempt) return null;
  const ids = problemsList.map((p) => p.id);
  if (attempt.finished_at) {
    return mapAttempt(attempt, problemsList, passScore, { active: false });
  }
  const ends = parseSqlUtc(attempt.ends_at);
  if (now.getTime() >= ends.getTime()) {
    const fresh = await finalizeAssessmentAttempt(env, attempt, problemsList, now);
    return mapAttempt(fresh, problemsList, passScore, { active: false });
  }
  const solved = await acceptedInWindow(env, attempt.user_id, ids, attempt.started_at, attempt.ends_at);
  const score = scoreForSolved(solved, problemsList);
  return mapAttempt(attempt, problemsList, passScore, { active: true, score, solvedCount: solved.size, maxScore: maxScoreFor(problemsList) });
}

export async function finalizeAssessmentAttempt(env, attempt, problemsList, now = new Date()) {
  if (!attempt) return null;
  if (attempt.finished_at) return attempt;
  const ends = parseSqlUtc(attempt.ends_at);
  const effectiveEnd = now.getTime() < ends.getTime() ? now : ends;
  const endSql = sqlNow(effectiveEnd);
  const solved = await acceptedInWindow(env, attempt.user_id, problemsList.map((p) => p.id), attempt.started_at, endSql);
  const score = scoreForSolved(solved, problemsList);
  const solvedCount = solved.size;
  const maxScore = maxScoreFor(problemsList);
  await env.DB.prepare(
    `UPDATE assessment_attempts
     SET ends_at = ?, finished_at = COALESCE(finished_at, ?), score = ?, solved_count = ?, max_score = ?
     WHERE id = ? AND finished_at IS NULL`
  ).bind(endSql, endSql, score, solvedCount, maxScore, attempt.id).run();
  return env.DB.prepare('SELECT * FROM assessment_attempts WHERE id = ?').bind(attempt.id).first();
}
