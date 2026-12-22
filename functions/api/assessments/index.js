import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, rateLimit, audit } from '../_auth.js';
import {
  PROBLEM_MAP, MIN_DURATION, MAX_DURATION, parseAssessmentProblems, problemMetadata,
  canManageAssessment, mapAssessment, getAttemptRow, liveOrFinalizeAttempt, parseJsonArraySafe
} from '../_assessments.js';
import { maxScoreFor } from '../_scoring.js';

const STAFF_ROLES = ['superadmin', 'org_admin', 'instructor'];

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const now = new Date();
  const rows = await env.DB.prepare(
    `SELECT a.*, u.username AS creator_username, u.display_name AS creator_name
     FROM assessments a LEFT JOIN users u ON u.id = a.created_by
     WHERE a.status = 'active' AND (a.institution_id IS NULL OR a.institution_id = ?)
     ORDER BY a.created_at DESC LIMIT 100`
  ).bind(user.institutionId || '').all();
  const assessments = [];
  for (const row of rows.results || []) {
    const ids = parseJsonArraySafe(row.problem_ids_json);
    const plist = problemMetadata(ids);
    const attemptRow = await getAttemptRow(env, row.id, user.id);
    const myAttempt = attemptRow ? await liveOrFinalizeAttempt(env, attemptRow, plist, Number(row.pass_score || 0), now) : null;
    assessments.push(mapAssessment(row, {
      creatorName: row.creator_name || row.creator_username || '',
      myAttempt,
      canManage: canManageAssessment(user, row)
    }));
  }

  let managed = [];
  if (STAFF_ROLES.includes(user.role)) {
    let managedRows;
    if (user.role === 'superadmin') {
      managedRows = await env.DB.prepare(
        `SELECT a.*, u.username AS creator_username, u.display_name AS creator_name,
           (SELECT COUNT(*) FROM assessment_attempts aa WHERE aa.assessment_id = a.id AND aa.finished_at IS NOT NULL) AS finished_count,
           (SELECT COUNT(*) FROM assessment_attempts aa WHERE aa.assessment_id = a.id) AS attempt_count
         FROM assessments a LEFT JOIN users u ON u.id = a.created_by
         ORDER BY a.created_at DESC LIMIT 100`
      ).all();
    } else if (user.institutionId && user.role === 'org_admin') {
      managedRows = await env.DB.prepare(
        `SELECT a.*, u.username AS creator_username, u.display_name AS creator_name,
           (SELECT COUNT(*) FROM assessment_attempts aa WHERE aa.assessment_id = a.id AND aa.finished_at IS NOT NULL) AS finished_count,
           (SELECT COUNT(*) FROM assessment_attempts aa WHERE aa.assessment_id = a.id) AS attempt_count
         FROM assessments a LEFT JOIN users u ON u.id = a.created_by
         WHERE a.institution_id = ? ORDER BY a.created_at DESC LIMIT 100`
      ).bind(user.institutionId).all();
    } else if (user.institutionId && user.role === 'instructor') {
      managedRows = await env.DB.prepare(
        `SELECT a.*, u.username AS creator_username, u.display_name AS creator_name,
           (SELECT COUNT(*) FROM assessment_attempts aa WHERE aa.assessment_id = a.id AND aa.finished_at IS NOT NULL) AS finished_count,
           (SELECT COUNT(*) FROM assessment_attempts aa WHERE aa.assessment_id = a.id) AS attempt_count
         FROM assessments a LEFT JOIN users u ON u.id = a.created_by
         WHERE a.institution_id = ? AND a.created_by = ? ORDER BY a.created_at DESC LIMIT 100`
      ).bind(user.institutionId, user.id).all();
    } else {
      managedRows = { results: [] };
    }
    managed = (managedRows.results || []).map((r) => mapAssessment(r, {
      creatorName: r.creator_name || r.creator_username || '',
      attemptCount: Number(r.attempt_count || 0),
      finishedCount: Number(r.finished_count || 0)
    }));
  }

  return json({ ok: true, assessments, managed });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: STAFF_ROLES });
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const title = String(body.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const description = String(body.description || '').trim().slice(0, 1000);
  const problemIds = parseAssessmentProblems(body.problemIds);
  const duration = Number(body.durationMinutes);
  if (title.length < 3) return bad('Assessment title must be at least 3 characters.');
  if (!problemIds) return bad('Select between 1 and 20 valid problems (for example p001, p017).');
  if (!Number.isInteger(duration) || duration < MIN_DURATION || duration > MAX_DURATION) {
    return bad('Duration must be a whole number between 5 and 180 minutes.');
  }

  let institutionId = null;
  if (user.role === 'superadmin') {
    const requested = String(body.institutionId || '').trim();
    if (requested) {
      const inst = await env.DB.prepare('SELECT id FROM institutions WHERE id = ?').bind(requested).first();
      if (!inst) return bad('Institution not found.', 404);
      institutionId = inst.id;
    }
  } else {
    if (!user.institutionId) return bad('Your staff account is not attached to an institution.', 403);
    institutionId = user.institutionId;
  }
  const limited = await rateLimit(env, 'assessment-create:' + user.id, 30, 3600);
  if (!limited.allowed) return bad('Too many assessments created. Try again shortly.', 429, { retryAfter: limited.retryAfter });

  const plist = problemMetadata(problemIds);
  const maxScore = maxScoreFor(plist);
  const passScore = Math.ceil(maxScore * 0.6);
  const id = uid();
  await env.DB.prepare(
    `INSERT INTO assessments (id, institution_id, created_by, title, description, problem_ids_json, duration_minutes, pass_score)
     VALUES (?,?,?,?,?,?,?,?)`
  ).bind(id, institutionId, user.id, title, description, JSON.stringify(problemIds), duration, passScore).run();
  await audit(env, request, user, 'assessment.created', {
    institutionId, targetType: 'assessment', targetId: id,
    details: { title, problems: problemIds.length, durationMinutes: duration, open: !institutionId }
  });
  const row = await env.DB.prepare('SELECT * FROM assessments WHERE id = ?').bind(id).first();
  return json({
    ok: true,
    assessment: mapAssessment(row, {
      creatorName: user.displayName || user.username,
      canManage: true,
      problems: plist,
      maxScore,
      attemptCount: 0,
      finishedCount: 0
    })
  }, 201);
}
