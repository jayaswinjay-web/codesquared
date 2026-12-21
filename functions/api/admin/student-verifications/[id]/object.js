import { bad } from '../../../_utils.js';
import { audit } from '../../../_auth.js';
import { requireAdmin } from '../../../_admin.js';
import { storageReady, storageUnavailable, consumeToken } from '../../../_student-verification.js';

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!storageReady(env)) return storageUnavailable();
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const raw = String(new URL(request.url).searchParams.get('token') || '').slice(0, 200);
  const token = await consumeToken(env, 'student_view_tokens', raw, params.id);
  if (!token) return bad('This view link is invalid, expired or already used.', 403);

  const row = await env.DB.prepare('SELECT object_key FROM student_verifications WHERE id = ?').bind(params.id).first();
  if (!row?.object_key) return bad('No ID document is stored for this verification.', 409);
  let object;
  try { object = await env.STUDENT_IDS.get(row.object_key, 'arrayBuffer'); } catch (_) { object = null; }
  if (!object) return bad('The ID document could not be read.', 404);

  await audit(env, request, auth.user, 'student_verification.viewed', {
    targetType: 'student_verification', targetId: params.id
  });
  const ext = row.object_key.split('.').pop() || 'bin';
  const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' }[ext] || 'application/octet-stream';
  return new Response(object, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline; filename="student-id.' + ext + '"'
    }
  });
}
