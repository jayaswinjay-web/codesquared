import { json, bad, readJson, uid } from '../../_utils.js';
import { audit } from '../../_auth.js';
import {
  cleanText, requireStaff, getBatchForStaff, staffUserIds, loadProgressMap,
  matchesCriteria, mapAward
} from '../../_enterprise.js';

const AWARD_SELECT = `
  SELECT a.*, d.code, d.name, d.description, d.category, d.tier,
         u.username, u.display_name, b.name AS batch_name
  FROM awards a
  JOIN award_definitions d ON d.id = a.definition_id
  JOIN users u ON u.id = a.user_id
  LEFT JOIN batches b ON b.id = a.batch_id`;

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const definitionId = cleanText(body.definitionId, 80);
  if (!definitionId) return bad('Choose an award to issue.');
  const def = await env.DB.prepare('SELECT * FROM award_definitions WHERE id = ?').bind(definitionId).first();
  if (!def) return bad('Award definition not found.', 404);
  if (def.status !== 'active') return bad('That award is disabled.', 409);
  const institutionId = def.institution_id || (body.institutionId || new URL(request.url).searchParams.get('institutionId') || null);
  if (!institutionId) return bad('Select the institution for this award.', 400);
  if (staff.user.role !== 'superadmin' && staff.user.institutionId !== institutionId) return bad('You do not manage this institution.', 403);

  let batch = null;
  let batchId = cleanText(body.batchId, 80) || null;
  if (batchId) {
    const found = await getBatchForStaff(env, request, staff.user, batchId);
    if (found.error) return found.error;
    if (found.batch.institution_id !== institutionId) return bad('That batch belongs to another institution.', 400);
    batch = found.batch;
  } else if (staff.user.role === 'instructor') {
    return bad('Teachers must choose a batch when issuing awards.');
  }

  let ids = [];
  if (batch) {
    const rows = await env.DB.prepare('SELECT user_id FROM batch_members WHERE batch_id = ? AND role = ?').bind(batch.id, 'student').all();
    const memberIds = (rows.results || []).map((r) => r.user_id);
    const requested = body.userIds || body.users || body.userId;
    ids = requested ? (await staffUserIds(env, institutionId, requested)).filter((id) => memberIds.includes(id)) : memberIds;
  } else {
    ids = await staffUserIds(env, institutionId, body.userIds || body.users || body.userId);
  }
  if (!ids.length) return bad('No students were selected.');
  ids = ids.slice(0, 500);

  let criteria = {};
  try { const v = JSON.parse(def.criteria_json || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) criteria = v; } catch (_) {}
  const progress = await loadProgressMap(env, ids);
  const override = body.override === true || body.override === 'true';
  const eligible = ids.filter((id) => matchesCriteria(progress.get(id), criteria) || override);
  if (!eligible.length) {
    return bad('None of the selected students meets the recorded criteria. Review their synced progress or issue manually with a reason.', 409);
  }

  const note = cleanText(body.note, 240);
  if (override && note.length < 4) return bad('A manual award needs a short reason in the note.');
  const issued = [];
  const skipped = [];
  for (const id of eligible) {
    const existing = batchId
      ? await env.DB.prepare("SELECT id FROM awards WHERE definition_id = ? AND user_id = ? AND batch_id = ? AND status = 'active'").bind(def.id, id, batchId).first()
      : await env.DB.prepare("SELECT id FROM awards WHERE definition_id = ? AND user_id = ? AND status = 'active'").bind(def.id, id).first();
    if (existing) { skipped.push(id); continue; }
    const aid = uid();
    await env.DB.prepare(
      `INSERT INTO awards (id, definition_id, user_id, institution_id, batch_id, issued_by, note, evidence_json, status)
       VALUES (?,?,?,?,?,?,?,?,'active')`
    ).bind(aid, def.id, id, institutionId, batchId, staff.user.id, note, JSON.stringify({
      criteria,
      progress: progress.get(id) || {},
      manual: override,
      source: 'account progress synced by the learner'
    })).run();
    const row = await env.DB.prepare(`${AWARD_SELECT} WHERE a.id = ?`).bind(aid).first();
    issued.push(mapAward(row));
  }
  for (const id of ids.filter((id) => !eligible.includes(id))) skipped.push(id);
  await audit(env, request, staff.user, 'award.issue', {
    institutionId, targetType: 'award_definition', targetId: def.id,
    details: { issued: issued.length, skipped: skipped.length, batchId, manual: override }
  });
  return json({ ok: true, issued, skipped, issuedCount: issued.length });
}
