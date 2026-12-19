import { json, bad, readJson, uid } from './_utils.js';
import { requireUser } from './_auth.js';
import { audit } from './_auth.js';
import {
  cleanText, cleanCode, cleanDate, mapBatch, requireStaff, resolveInstitutionId,
  getClassAccess, BATCH_STATUSES
} from './_enterprise.js';

const BATCH_SELECT = `
  SELECT b.*, c.name AS class_name,
    (SELECT COUNT(*) FROM batch_members bm WHERE bm.batch_id = b.id) AS member_count,
    (SELECT COUNT(*) FROM awards a WHERE a.batch_id = b.id AND a.status = 'active') AS award_count,
    (SELECT COUNT(*) FROM certificates c2 WHERE c2.batch_id = b.id AND c2.status = 'active') AS certificate_count
  FROM batches b LEFT JOIN classes c ON c.id = b.class_id`;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  if (!['superadmin', 'org_admin', 'instructor'].includes(user.role)) {
    const rows = await env.DB.prepare(
      `${BATCH_SELECT} JOIN batch_members mine ON mine.batch_id = b.id
       WHERE mine.user_id = ? AND b.status = 'active' ORDER BY b.created_at DESC LIMIT 200`
    ).bind(user.id).all();
    return json({ ok: true, scope: 'member', batches: (rows.results || []).map(mapBatch) });
  }
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const instId = await resolveInstitutionId(env, request, user);
  if (!instId) return bad('Select an institution first (institutionId is required for platform administrators).', 400);
  let rows;
  if (user.role === 'instructor') {
    rows = await env.DB.prepare(
      `${BATCH_SELECT} WHERE b.institution_id = ? AND (b.class_id IS NULL AND b.created_by = ? OR EXISTS (
         SELECT 1 FROM classes c2 JOIN class_members cm ON cm.class_id = c2.id
         WHERE c2.id = b.class_id AND cm.user_id = ? AND (c2.teacher_id = ? OR cm.role = 'teacher')
       )) ORDER BY b.created_at DESC LIMIT 300`
    ).bind(instId, user.id, user.id, user.id).all();
  } else {
    rows = await env.DB.prepare(`${BATCH_SELECT} WHERE b.institution_id = ? ORDER BY b.created_at DESC LIMIT 300`).bind(instId).all();
  }
  return json({ ok: true, scope: 'staff', institutionId: instId, batches: (rows.results || []).map(mapBatch) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const name = cleanText(body.name, 100);
  const code = cleanCode(body.code, name.replace(/[^A-Za-z0-9]+/g, '').slice(0, 8).toUpperCase() || uid().slice(0, 6).toUpperCase());
  if (name.length < 2) return bad('Enter a batch name.');
  if (code.length < 2) return bad('Enter a batch code.');
  const description = cleanText(body.description, 400);
  const status = BATCH_STATUSES.includes(body.status) ? body.status : 'active';
  const start = cleanDate(body.startDate);
  const end = cleanDate(body.endDate);
  if (start.error) return bad(start.error);
  if (end.error) return bad(end.error);
  if (start.value && end.value && end.value < start.value) return bad('End date must be after the start date.');
  const instId = await resolveInstitutionId(env, request, staff.user);
  if (!instId) return bad('Select an institution first (institutionId is required for platform administrators).', 400);
  const classId = cleanText(body.classId, 80) || null;
  if (staff.user.role === 'instructor' && !classId) {
    return bad('Teachers must link a batch to one of their classes.');
  }
  if (classId) {
    const access = await getClassAccess(env, staff.user, classId);
    if (access.error) return bad('You do not manage that class.', 403);
    if (access.cls.institution_id !== instId) return bad('That class belongs to a different institution.', 400);
  }
  const exists = await env.DB.prepare('SELECT id FROM batches WHERE institution_id = ? AND code = ?').bind(instId, code).first();
  if (exists) return bad('That batch code is already used in this institution.', 409);
  const id = uid();
  await env.DB.prepare(
    `INSERT INTO batches (id, institution_id, class_id, name, code, description, start_date, end_date, status, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).bind(id, instId, classId, name, code, description, start.value, end.value, status, staff.user.id).run();
  await audit(env, request, staff.user, 'batch.create', { institutionId: instId, targetType: 'batch', targetId: id, details: { name, code, classId } });
  const row = await env.DB.prepare(`${BATCH_SELECT} WHERE b.id = ?`).bind(id).first();
  return json({ ok: true, batch: mapBatch(row) }, 201);
}
