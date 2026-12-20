import { json, bad, readJson } from '../../_utils.js';
import { audit } from '../../_auth.js';
import { requireAdmin } from '../../_admin.js';

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const status = String(body.status || '').trim().toLowerCase();
  if (!['new', 'read', 'archived'].includes(status)) {
    return bad('Status must be new, read, or archived.');
  }
  const row = await env.DB.prepare('SELECT id, status, plan FROM contact_requests WHERE id = ?').bind(params.id).first();
  if (!row) return bad('Contact request not found.', 404);
  await env.DB.prepare("UPDATE contact_requests SET status = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(status, params.id).run();
  await audit(env, request, auth.user, 'contact.request_updated', {
    targetType: 'contact_request', targetId: params.id,
    details: { from: row.status, to: status }
  });
  return json({ ok: true, request: { id: params.id, status } });
}
