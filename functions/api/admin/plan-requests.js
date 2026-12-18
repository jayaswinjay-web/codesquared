import { json, bad } from '../_utils.js';
import { requireAdmin } from '../_admin.js';

function mapRequest(r) {
  return {
    id: r.id, userId: r.user_id, username: r.username || '', displayName: r.display_name || '',
    userEmail: r.email || '', institutionId: r.institution_id || null,
    institutionName: r.institution_name || '', requestedPlan: r.requested_plan,
    organizationName: r.organization_name || '', note: r.note || '', status: r.status,
    reviewedBy: r.reviewed_by || null, reviewerUsername: r.reviewer_username || '',
    reviewedAt: r.reviewed_at || null, createdAt: r.created_at
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const url = new URL(request.url);
  const status = String(url.searchParams.get('status') || '').trim().toLowerCase();
  if (status && !['pending', 'approved', 'rejected'].includes(status)) {
    return bad('Status filter must be pending, approved, or rejected.');
  }

  const where = [];
  const binds = [];
  if (actor.role !== 'superadmin') {
    if (!actor.institutionId) {
      where.push('pr.user_id = ?');
      binds.push(actor.id);
    } else {
      where.push('(pr.institution_id = ? OR pr.user_id = ?)');
      binds.push(actor.institutionId, actor.id);
    }
  }
  if (status) {
    where.push('pr.status = ?');
    binds.push(status);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT pr.*, u.username, u.display_name, u.email, i.name AS institution_name, ru.username AS reviewer_username
     FROM plan_requests pr
     JOIN users u ON u.id = pr.user_id
     LEFT JOIN institutions i ON i.id = pr.institution_id
     LEFT JOIN users ru ON ru.id = pr.reviewed_by
     ${whereSql}
     ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.created_at DESC, pr.rowid DESC
     LIMIT 200`
  ).bind(...binds).all();

  const pendingCount = (rows.results || []).filter((r) => r.status === 'pending').length;
  return json({
    ok: true,
    canReview: actor.role === 'superadmin',
    pendingCount,
    requests: (rows.results || []).map(mapRequest)
  });
}
