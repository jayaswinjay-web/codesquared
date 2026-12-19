import { json, bad, readJson } from '../../../_utils.js';
import { audit } from '../../../_auth.js';
import { cleanText, requireStaff } from '../../../_enterprise.js';

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  if (staff.user.role === 'instructor') return bad('Only organization administrators can change issued awards.', 403);
  const id = decodeURIComponent(new URL(request.url).pathname.split('/').filter(Boolean).pop() || '');
  const row = await env.DB.prepare('SELECT * FROM awards WHERE id = ?').bind(id).first();
  if (!row) return bad('Award not found.', 404);
  if (staff.user.role !== 'superadmin' && staff.user.institutionId !== row.institution_id) return bad('You do not manage this award.', 403);
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  if (body.status !== 'revoked' && body.status !== 'active') return bad('Status must be active or revoked.');
  const note = cleanText(body.note, 240);
  if (body.status === 'revoked' && note.length < 4) return bad('Give a short reason for revoking the award.');
  await env.DB.prepare(
    "UPDATE awards SET status = ?, note = CASE WHEN ? = '' THEN note ELSE ? END, revoked_at = ?, revoked_by = ? WHERE id = ?"
  ).bind(body.status, note, note, body.status === 'revoked' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null, staff.user.id, id).run();
  await audit(env, request, staff.user, 'award.status', { institutionId: row.institution_id, targetType: 'award', targetId: id, details: { status: body.status, note } });
  return json({ ok: true });
}
