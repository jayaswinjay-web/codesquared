import { json, bad } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';
import {
  parseJsonArraySafe, problemMetadata, canManageAssessment, canSeeAssessment,
  mapAssessment, getAttemptRow, liveOrFinalizeAttempt, finalizeAssessmentAttempt
} from '../_assessments.js';
import { maxScoreFor } from '../_scoring.js';

async function loadAssessment(env, id) {
  return env.DB.prepare(
    `SELECT a.*, u.username AS creator_username, u.display_name AS creator_name
     FROM assessments a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?`
  ).bind(id).first();
}

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const id = String(params.id || '').trim();
  const row = await loadAssessment(env, id);
  if (!row) return bad('Assessment not found.', 404);
  if (!canSeeAssessment(user, row)) return bad('This assessment is not available to your account.', 403);
  const manage = canManageAssessment(user, row);
  const ids = parseJsonArraySafe(row.problem_ids_json);
  const plist = problemMetadata(ids);
  const maxScore = maxScoreFor(plist);
  const passScore = Number(row.pass_score || 0);
  const now = new Date();
  const attemptRow = await getAttemptRow(env, id, user.id);
  const myAttempt = attemptRow ? await liveOrFinalizeAttempt(env, attemptRow, plist, passScore, now) : null;

  let attempts = null;
  if (manage) {
    const pending = await env.DB.prepare(
      'SELECT * FROM assessment_attempts WHERE assessment_id = ? AND finished_at IS NULL AND ends_at <= ? LIMIT 500'
    ).bind(id, now.toISOString().slice(0, 19).replace('T', ' ')).all();
    for (const pendingRow of pending.results || []) {
      await finalizeAssessmentAttempt(env, pendingRow, plist, now);
    }
    const attemptRows = await env.DB.prepare(
      `SELECT aa.*, u.username, u.display_name FROM assessment_attempts aa
       JOIN users u ON u.id = aa.user_id WHERE aa.assessment_id = ?
       ORDER BY aa.score DESC, COALESCE(aa.finished_at, '9999-12-31') ASC, u.username ASC LIMIT 500`
    ).bind(id).all();
    attempts = (attemptRows.results || []).map((a) => ({
      id: a.id,
      userId: a.user_id,
      username: a.username,
      displayName: a.display_name || a.username,
      startedAt: a.started_at,
      endsAt: a.ends_at,
      finishedAt: a.finished_at || null,
      score: Number(a.score || 0),
      solvedCount: Number(a.solved_count || 0),
      maxScore: Number(a.max_score || maxScore),
      passed: !!a.finished_at && Number(a.score || 0) >= passScore,
      active: !a.finished_at
    }));
  }

  return json({
    ok: true,
    assessment: mapAssessment(row, {
      creatorName: row.creator_name || row.creator_username || '',
      canManage: manage,
      problems: plist,
      maxScore,
      passScore
    }),
    myAttempt,
    attempts
  });
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const row = await loadAssessment(env, params.id);
  if (!row) return bad('Assessment not found.', 404);
  if (!canManageAssessment(auth.user, row)) return bad('You do not have permission to manage this assessment.', 403);
  await env.DB.prepare("UPDATE assessments SET status = 'archived', updated_at = datetime('now') WHERE id = ?").bind(row.id).run();
  await audit(env, request, auth.user, 'assessment.archived', {
    institutionId: row.institution_id || undefined, targetType: 'assessment', targetId: row.id,
    details: { title: row.title }
  });
  return json({ ok: true });
}
