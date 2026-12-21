import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';
import { createToken } from '../_student-verification.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin'] });
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const requestId = String(body.requestId || '').trim().slice(0, 120);
  if (!requestId) return bad('Choose a Student (India) plan request.');

  const planRequest = await env.DB.prepare(
    "SELECT * FROM plan_requests WHERE id = ? AND requested_plan = 'student_india'"
  ).bind(requestId).first();
  if (!planRequest) return bad('Student (India) plan request not found.', 404);
  if (planRequest.status !== 'pending') return bad('That plan request is no longer pending.', 409);

  let verification = await env.DB.prepare(
    'SELECT * FROM student_verifications WHERE user_id = ?'
  ).bind(planRequest.user_id).first();
  if (verification && verification.status === 'pending_upload' && verification.request_id !== requestId) {
    return bad('This student already has an upload link for another request.', 409);
  }
  if (verification && !['pending_upload', 'needs_more_info'].includes(verification.status)) {
    return bad('This student verification has already been decided.', 409);
  }
  if (!verification) {
    const id = uid();
    await env.DB.prepare(
      "INSERT INTO student_verifications (id, user_id, request_id, status) VALUES (?,?,?,'pending_upload')"
    ).bind(id, planRequest.user_id, requestId).run();
    verification = await env.DB.prepare('SELECT * FROM student_verifications WHERE id = ?').bind(id).first();
  } else {
    if (verification.status === 'needs_more_info' && verification.object_key) {
      try {
        if (env.STUDENT_IDS) await env.STUDENT_IDS.delete(verification.object_key);
      } catch (_) { /* issue the new link even if the old object is already gone */ }
      await env.DB.prepare(
        "UPDATE student_verifications SET object_key = NULL, uploaded_at = NULL, reviewed_by = NULL, reviewed_at = NULL, verified_until = NULL, purge_after = NULL, purged_at = datetime('now') WHERE id = ?"
      ).bind(verification.id).run();
      await audit(env, request, auth.user, 'student_verification.purged', {
        targetType: 'student_verification', targetId: verification.id, details: { reason: 'reupload' }
      });
    }
    await env.DB.prepare(
      "UPDATE student_verifications SET request_id = ?, status = 'pending_upload', reason_code = NULL WHERE id = ?"
    ).bind(requestId, verification.id).run();
  }

  const { raw, hash } = await createToken(env, verification.id, auth.user.id, 'upload', 48);
  const expires = await env.DB.prepare('SELECT expires_at FROM student_upload_tokens WHERE token_hash = ?').bind(hash).first();
  await audit(env, request, auth.user, 'student_verification.upload_link_created', {
    targetType: 'student_verification', targetId: verification.id,
    details: { requestId, userId: planRequest.user_id }
  });
  return json({
    ok: true,
    verificationId: verification.id,
    token: raw,
    url: '/student-verification?token=' + encodeURIComponent(raw),
    expiresAt: expires?.expires_at || null
  }, 201);
}
