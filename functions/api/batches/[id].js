import { json, bad, readJson } from '../_utils.js';
import { audit } from '../_auth.js';
import {
  cleanText, cleanCode, cleanDate, mapBatch, requireStaff, getBatchForStaff,
  getClassAccess, BATCH_STATUSES
} from '../_enterprise.js';

const BATCH_SELECT = `
  SELECT b.*, c.name AS class_name,
    (SELECT COUNT(*) FROM batch_members bm WHERE bm.batch_id = b.id) AS member_count,
    (SELECT COUNT(*) FROM awards a WHERE a.batch_id = b.id AND a.status = 'active') AS award_count,
    (SELECT COUNT(*) FROM certificates c2 WHERE c2.batch_id = b.id AND c2.status = 'active') AS certificate_count
  FROM batches b LEFT JOIN classes c ON c.id = b.class_id`;

async function loadBatch(request, env) {
  const staff = await requireStaff(env, request);
  if (staff.error) return staff;
  const id = decodeURIComponent(new URL(request.url).pathname.split('/').filter(Boolean).pop() || '');
  const found = await getBatchForStaff(env, request, staff.user, id);
  if (found.error) return found;
  return { ...staff, ...found };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const ctx = await loadBatch(request, env);
  if (ctx.error) return ctx.error;
  const row = await env.DB.prepare(`${BATCH_SELECT} WHERE b.id = ?`).bind(ctx.batch.id).first();
  return json({ ok: true, batch: mapBatch(row) });
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const ctx = await loadBatch(request, env);
  if (ctx.error) return ctx.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const name = body.name !== undefined ? cleanText(body.name, 100) : ctx.batch.name;
  if (name.length < 2) return bad('Enter a batch name.');
  const code = body.code !== undefined ? cleanCode(body.code, ctx.batch.code) : ctx.batch.code;
  if (code.length < 2) return bad('Enter a batch code.');
  const status = body.status !== undefined ? (BATCH_STATUSES.includes(body.status) ? body.status : ctx.batch.status) : ctx.batch.status;
  const description = body.description !== undefined ? cleanText(body.description, 400) : ctx.batch.description || '';
  const start = body.startDate !== undefined ? cleanDate(body.startDate) : { value: ctx.batch.start_date || null };
  const end = body.endDate !== undefined ? cleanDate(body.endDate) : { value: ctx.batch.end_date || null };
  if (start.error) return bad(start.error);
  if (end.error) return bad(end.error);
  if (start.value && end.value && end.value < start.value) return bad('End date must be after the start date.');
  let classId = ctx.batch.class_id || null;
  if (body.classId !== undefined) {
    classId = cleanText(body.classId, 80) || null;
    if (ctx.user.role === 'instructor' && !classId) return bad('Teachers must link a batch to one of their classes.');
    if (classId) {
      const access = await getClassAccess(env, ctx.user, classId);
      if (access.error || access.cls.institution_id !== ctx.institutionId) return bad('You do not manage that class.', 403);
    }
  }
  const duplicate = await env.DB.prepare('SELECT id FROM batches WHERE institution_id = ? AND code = ? AND id <> ?')
    .bind(ctx.institutionId, code, ctx.batch.id).first();
  if (duplicate) return bad('That batch code is already used in this institution.', 409);
  await env.DB.prepare(
    `UPDATE batches SET name=?, code=?, description=?, start_date=?, end_date=?, status=?, class_id=?, updated_at=datetime('now')
     WHERE id = ? AND institution_id = ?`
  ).bind(name, code, description, start.value, end.value, status, classId, ctx.batch.id, ctx.institutionId).run();
  await audit(env, request, ctx.user, 'batch.update', { institutionId: ctx.institutionId, targetType: 'batch', targetId: ctx.batch.id, details: { name, code, status } });
  const row = await env.DB.prepare(`${BATCH_SELECT} WHERE b.id = ?`).bind(ctx.batch.id).first();
  return json({ ok: true, batch: mapBatch(row) });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const ctx = await loadBatch(request, env);
  if (ctx.error) return ctx.error;
  // Awards and certificates keep their batch_id null after a batch is deleted,
  // so issued records are never silently erased.
  await env.DB.prepare('UPDATE awards SET batch_id = NULL WHERE batch_id = ?').bind(ctx.batch.id).run();
  await env.DB.prepare('UPDATE certificates SET batch_id = NULL WHERE batch_id = ?').bind(ctx.batch.id).run();
  await env.DB.prepare('DELETE FROM batches WHERE id = ? AND institution_id = ?').bind(ctx.batch.id, ctx.institutionId).run();
  await audit(env, request, ctx.user, 'batch.delete', { institutionId: ctx.institutionId, targetType: 'batch', targetId: ctx.batch.id });
  return json({ ok: true });
}
