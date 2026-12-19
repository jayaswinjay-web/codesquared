import { json, bad, readJson, uid } from '../_utils.js';
import { audit } from '../_auth.js';
import {
  cleanText, requireStaff, getBatchForStaff, staffUserIds, loadProgressMap,
  ensureUniqueIssueCode, mapCertificate
} from '../_enterprise.js';

const CERT_SELECT = `
  SELECT c.*, u.username, u.display_name, i.name AS institution_name, b.name AS batch_name
  FROM certificates c
  JOIN users u ON u.id = c.user_id
  LEFT JOIN institutions i ON i.id = c.institution_id
  LEFT JOIN batches b ON b.id = c.batch_id`;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const url = new URL(request.url);
  const instId = staff.user.role === 'superadmin' ? url.searchParams.get('institutionId') || null : staff.user.institutionId;
  const rows = instId
    ? await env.DB.prepare(`${CERT_SELECT} WHERE c.institution_id = ? ORDER BY c.issued_at DESC LIMIT 500`).bind(instId).all()
    : await env.DB.prepare(`${CERT_SELECT} ORDER BY c.issued_at DESC LIMIT 500`).all();
  return json({ ok: true, institutionId: instId, certificates: (rows.results || []).map(mapCertificate) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  if (staff.user.role === 'instructor') return bad('Only organization administrators can issue certificates.', 403);
  const title = cleanText(body.title, 120) || 'Certificate of Completion';
  const trackId = cleanText(body.trackId, 40) || null;
  const batchId = cleanText(body.batchId, 80) || null;
  let batch = null;
  if (batchId) {
    const found = await getBatchForStaff(env, request, staff.user, batchId);
    if (found.error) return found.error;
    batch = found.batch;
  }
  const institutionId = batch ? batch.institution_id
    : staff.user.role === 'superadmin'
      ? (cleanText(body.institutionId, 80) || new URL(request.url).searchParams.get('institutionId') || staff.user.institutionId)
      : staff.user.institutionId;
  if (!institutionId) return bad('Select an institution for this certificate.', 400);
  if (staff.user.role !== 'superadmin' && staff.user.institutionId !== institutionId) return bad('You do not manage this institution.', 403);
  let ids = [];
  if (batch) {
    const members = await env.DB.prepare("SELECT user_id FROM batch_members WHERE batch_id = ? AND role = 'student'").bind(batch.id).all();
    const memberIds = (members.results || []).map((r) => r.user_id);
    const requested = body.userIds || body.users || body.userId;
    ids = requested ? (await staffUserIds(env, institutionId, requested)).filter((id) => memberIds.includes(id)) : memberIds;
  } else {
    ids = await staffUserIds(env, institutionId, body.userIds || body.users || body.userId);
  }
  if (!ids.length) return bad('No students were selected.');
  ids = ids.slice(0, 500);
  const progress = await loadProgressMap(env, ids);
  const note = cleanText(body.note, 400);
  const issued = [];
  for (const id of ids) {
    const code = await ensureUniqueIssueCode(env);
    const certificateId = uid();
    await env.DB.prepare(
      `INSERT INTO certificates
       (id, verification_code, user_id, institution_id, batch_id, title, track_id, evidence_json, status, issued_by)
       VALUES (?,?,?,?,?,?,?,?,'active',?)`
    ).bind(
      certificateId, code, id, institutionId, batchId, title, trackId,
      JSON.stringify({
        note,
        trackId,
        progress: progress.get(id) || {},
        source: 'account progress synced by the learner and reviewed by staff'
      }),
      staff.user.id
    ).run();
    const row = await env.DB.prepare(`${CERT_SELECT} WHERE c.id = ?`).bind(certificateId).first();
    issued.push(mapCertificate(row));
  }
  await audit(env, request, staff.user, 'certificate.issue', {
    institutionId, targetType: 'certificate', targetId: batchId || institutionId,
    details: { count: issued.length, title, trackId, batchId }
  });
  return json({ ok: true, issued, issuedCount: issued.length });
}
