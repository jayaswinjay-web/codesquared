import { json, bad, sha256Hex, getIp } from '../_utils.js';
import { requireUser, audit, rateLimit } from '../_auth.js';
import {
  storageReady, storageUnavailable, validateIdFile, objectKey, purgeAfter
} from '../_student-verification.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!storageReady(env)) return storageUnavailable();
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const limited = await rateLimit(env, `student-upload:${user.id}:${getIp(request) || 'unknown'}`, 10, 3600);
  if (!limited.allowed) return bad('Too many upload attempts. Try again later.', 429, { retryAfter: limited.retryAfter });

  let form;
  try { form = await request.formData(); } catch { return bad('Upload must be a multipart form.'); }
  const rawToken = String(form.get('token') || '').slice(0, 200);
  const file = form.get('file');
  if (!rawToken) return bad('Missing upload link token.');
  if (!file || typeof file.arrayBuffer !== 'function') return bad('Choose a JPEG, PNG, WebP or PDF student ID.');

  const hash = await sha256Hex(rawToken);
  const tokenRow = await env.DB.prepare(
    `SELECT * FROM student_upload_tokens
     WHERE token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')`
  ).bind(hash).first();
  if (!tokenRow) return bad('This upload link is invalid, expired or already used.', 403);

  const verification = await env.DB.prepare(
    'SELECT * FROM student_verifications WHERE id = ? AND user_id = ?'
  ).bind(tokenRow.verification_id, user.id).first();
  if (!verification) return bad('This upload link belongs to a different account.', 403);
  if (verification.status !== 'pending_upload' || verification.object_key) {
    return bad('An ID has already been uploaded for this verification.', 409);
  }

  const bytes = await file.arrayBuffer();
  const check = validateIdFile(bytes, file.type);
  if (check.error) return bad(check.error);

  const key = objectKey(verification.id, check.ext);
  try {
    await env.STUDENT_IDS.put(key, bytes, { metadata: { kind: 'student-id', userId: user.id } });
  } catch (_) {
    return bad('The ID could not be stored right now. Try again later.', 503);
  }

  await env.DB.prepare(
    `UPDATE student_verifications
     SET status = 'pending_review', object_key = ?, uploaded_at = datetime('now'), purge_after = ?
     WHERE id = ? AND status = 'pending_upload' AND object_key IS NULL`
  ).bind(key, purgeAfter(), verification.id).run();
  await env.DB.prepare('UPDATE student_upload_tokens SET used_at = datetime(\'now\') WHERE id = ?').bind(tokenRow.id).run();
  await audit(env, request, user, 'student_verification.uploaded', {
    targetType: 'student_verification', targetId: verification.id,
    details: { mime: check.type, bytes: bytes.byteLength, requestId: verification.request_id }
  });
  return json({ ok: true, status: 'pending_review', verificationId: verification.id });
}
