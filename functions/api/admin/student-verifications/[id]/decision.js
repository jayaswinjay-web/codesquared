import { json, bad, readJson } from '../../../_utils.js';
import { audit } from '../../../_auth.js';
import { requireAdmin } from '../../../_admin.js';
import { REASON_CODES, verifyUntil, purgeAfter } from '../../../_student-verification.js';

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const status = String(body.status || '').trim().toLowerCase();
  if (!['approved', 'rejected', 'needs_more_info'].includes(status)) {
    return bad('Status must be approved, rejected or needs_more_info.');
  }
  const reasonCode = String(body.reasonCode || '').trim().toLowerCase();
  if (status !== 'approved' && !REASON_CODES.includes(reasonCode)) {
    return bad('Choose a valid reason code.');
  }

  const row = await env.DB.prepare(
    `SELECT sv.*, pr.status AS request_status
     FROM student_verifications sv LEFT JOIN plan_requests pr ON pr.id = sv.request_id WHERE sv.id = ?`
  ).bind(params.id).first();
  if (!row) return bad('Verification not found.', 404);
  if (!row.object_key) return bad('No ID document has been uploaded for review.', 409);
  if (['approved', 'rejected'].includes(row.status)) return bad('This verification has already been decided.', 409);

  const until = status === 'approved' ? verifyUntil() : null;
  await env.DB.prepare(
    `UPDATE student_verifications
     SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), reason_code = ?,
         verified_until = ?, purge_after = ?
     WHERE id = ? AND status NOT IN ('approved','rejected')`
  ).bind(status, auth.user.id, status === 'approved' ? null : reasonCode, until, purgeAfter(), params.id).run();

  if (row.request_id && row.request_status === 'pending') {
    const requestStatus = status === 'approved' ? 'approved' : 'rejected';
    await env.DB.prepare(
      "UPDATE plan_requests SET status = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND status = 'pending'"
    ).bind(requestStatus, auth.user.id, row.request_id).run();
  }

  await audit(env, request, auth.user, 'student_verification.decided', {
    targetType: 'student_verification', targetId: params.id,
    details: { status, reasonCode: status === 'approved' ? null : reasonCode, requestId: row.request_id }
  });
  return json({ ok: true, verification: { id: params.id, status, verifiedUntil: until } });
}
