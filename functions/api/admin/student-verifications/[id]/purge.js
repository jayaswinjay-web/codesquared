import { json, bad } from '../../../_utils.js';
import { audit } from '../../../_auth.js';
import { requireAdmin } from '../../../_admin.js';
import { storageReady, storageUnavailable } from '../../../_student-verification.js';

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!storageReady(env)) return storageUnavailable();
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const row = await env.DB.prepare('SELECT id, object_key, purged_at FROM student_verifications WHERE id = ?').bind(params.id).first();
  if (!row) return bad('Verification not found.', 404);
  if (!row.object_key) return json({ ok: true, purged: true, alreadyPurged: true });

  try { await env.STUDENT_IDS.delete(row.object_key); } catch (_) { /* mark as purged even if already gone */ }
  await env.DB.prepare("UPDATE student_verifications SET object_key = NULL, purged_at = datetime('now') WHERE id = ?").bind(params.id).run();
  await audit(env, request, auth.user, 'student_verification.purged', {
    targetType: 'student_verification', targetId: params.id, details: { reason: 'manual' }
  });
  return json({ ok: true, purged: true });
}
