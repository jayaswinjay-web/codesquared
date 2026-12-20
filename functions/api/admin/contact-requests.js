import { json, bad } from '../_utils.js';
import { requireAdmin } from '../_admin.js';

function mapRequest(r) {
  return {
    id: r.id,
    userId: r.user_id || null,
    name: r.name || '',
    email: r.email || '',
    role: r.role || '',
    plan: r.plan || 'general',
    institutionSize: r.institution_size || '',
    message: r.message || '',
    status: r.status || 'new',
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const status = String(url.searchParams.get('status') || '').trim().toLowerCase();
  if (status && !['new', 'read', 'archived'].includes(status)) {
    return bad('Status filter must be new, read, or archived.');
  }
  const rows = status
    ? await env.DB.prepare('SELECT * FROM contact_requests WHERE status = ? ORDER BY created_at DESC, rowid DESC LIMIT 200').bind(status).all()
    : await env.DB.prepare('SELECT * FROM contact_requests ORDER BY created_at DESC, rowid DESC LIMIT 200').all();
  const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM contact_requests WHERE status = 'new'").first();
  return json({
    ok: true,
    newCount: Number(countRow?.n || 0),
    requests: (rows.results || []).map(mapRequest)
  });
}
