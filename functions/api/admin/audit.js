import { json, bad } from '../_utils.js';
import { requireAdmin } from '../_admin.js';

function mapAudit(r) {
  let details = {};
  try { const v = JSON.parse(r.details_json || '{}'); details = v && typeof v === 'object' ? v : {}; } catch (_) { details = {}; }
  return {
    id: r.id, actorUserId: r.actor_user_id || null, actorUsername: r.actor_username || 'system',
    actorRole: r.actor_role || '', institutionId: r.institution_id || null,
    action: r.action, targetType: r.target_type || '', targetId: r.target_id || '',
    details, ip: r.ip || '', userAgent: r.user_agent || '', createdAt: r.created_at
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const url = new URL(request.url);

  const where = [];
  const binds = [];
  let institutionFilter = String(url.searchParams.get('institutionId') || '').trim();
  if (actor.role !== 'superadmin') {
    if (!actor.institutionId) return bad('Your admin account is not assigned to an institution.', 400);
    institutionFilter = actor.institutionId;
  }
  if (institutionFilter) {
    if (institutionFilter === 'none' && actor.role === 'superadmin') {
      where.push('institution_id IS NULL');
    } else {
      where.push('institution_id = ?');
      binds.push(institutionFilter);
    }
  }

  const action = String(url.searchParams.get('action') || '').trim().slice(0, 80);
  if (action) {
    where.push('action LIKE ?');
    binds.push(`%${action}%`);
  }
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
  if (q) {
    const like = `%${q}%`;
    where.push("(lower(COALESCE(actor_username, '')) LIKE ? OR lower(action) LIKE ? OR lower(COALESCE(target_id, '')) LIKE ? OR lower(COALESCE(details_json, '')) LIKE ?)");
    binds.push(like, like, like, like);
  }

  let limit = parseInt(url.searchParams.get('limit') || '100', 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 100;
  limit = Math.min(200, limit);
  let offset = parseInt(url.searchParams.get('offset') || '0', 10);
  if (!Number.isFinite(offset) || offset < 0) offset = 0;

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM audit_logs ${whereSql}`).bind(...binds).first();
  const rows = await env.DB.prepare(
    `SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`
  ).bind(...binds, limit, offset).all();

  const actionBinds = [];
  let actionWhere = '';
  if (actor.role !== 'superadmin' && actor.institutionId) {
    actionWhere = 'WHERE institution_id = ?';
    actionBinds.push(actor.institutionId);
  }
  const actionRows = await env.DB.prepare(
    `SELECT DISTINCT action FROM audit_logs ${actionWhere} ORDER BY action ASC LIMIT 80`
  ).bind(...actionBinds).all();

  return json({
    ok: true,
    total: Number(countRow?.n || 0),
    limit, offset,
    actions: (actionRows.results || []).map((a) => a.action),
    logs: (rows.results || []).map(mapAudit)
  });
}
