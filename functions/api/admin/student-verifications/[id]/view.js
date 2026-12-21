import { json, bad } from '../../../_utils.js';
import { audit } from '../../../_auth.js';
import { requireAdmin } from '../../../_admin.js';
import { storageReady, storageUnavailable, createToken, viewExpiry } from '../../../_student-verification.js';

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!storageReady(env)) return storageUnavailable();
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const row = await env.DB.prepare(
    'SELECT id, object_key, status FROM student_verifications WHERE id = ?'
  ).bind(params.id).first();
  if (!row) return bad('Verification not found.', 404);
  if (!row.object_key) return bad('No ID document is stored for this verification.', 409);

  const { raw, hash } = await createToken(env, row.id, auth.user.id, 'view', 5 / 60);
  const expires = await env.DB.prepare('SELECT expires_at FROM student_view_tokens WHERE token_hash = ?').bind(hash).first();
  await audit(env, request, auth.user, 'student_verification.view_requested', {
    targetType: 'student_verification', targetId: row.id
  });
  return json({
    ok: true,
    url: '/api/admin/student-verifications/' + encodeURIComponent(row.id) + '/object?token=' + encodeURIComponent(raw),
    expiresAt: expires?.expires_at || viewExpiry()
  });
}
