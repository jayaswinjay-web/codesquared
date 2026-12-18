import { json, bad } from '../_utils.js';
import { ROLES, normalizeRole } from '../_auth.js';
import { requireAdmin, ADMIN_USER_SELECT, mapAdminUser } from '../_admin.js';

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
    if (institutionFilter === 'none') {
      if (actor.role !== 'superadmin') return bad('You do not have access to platform-only users.', 403);
      where.push('u.institution_id IS NULL');
    } else {
      where.push('u.institution_id = ?');
      binds.push(institutionFilter);
    }
  }

  const roleParam = String(url.searchParams.get('role') || '').trim().toLowerCase();
  if (roleParam) {
    if (roleParam === 'user' || roleParam === 'all') { /* no filter */ }
    else {
      const role = normalizeRole(roleParam);
      if (!ROLES.includes(role)) return bad('Unknown role filter.');
      if (roleParam === 'superadmin' || role === 'superadmin') {
        if (actor.role !== 'superadmin') return bad('You do not have access to super admin accounts.', 403);
      }
      where.push('u.role = ?');
      binds.push(role);
    }
  }

  const status = String(url.searchParams.get('status') || '').trim().toLowerCase();
  if (status) {
    if (!['active', 'disabled'].includes(status)) return bad('Status filter must be active or disabled.');
    where.push('u.status = ?');
    binds.push(status);
  }

  const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 80);
  if (q) {
    const like = `%${q}%`;
    where.push("(lower(u.username) LIKE ? OR lower(u.display_name) LIKE ? OR lower(COALESCE(u.email, '')) LIKE ?)");
    binds.push(like, like, like);
  }

  let limit = parseInt(url.searchParams.get('limit') || '200', 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 200;
  limit = Math.min(500, limit);
  let offset = parseInt(url.searchParams.get('offset') || '0', 10);
  if (!Number.isFinite(offset) || offset < 0) offset = 0;

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users u ${whereSql}`).bind(...binds).first();
  const rows = await env.DB.prepare(`${ADMIN_USER_SELECT} ${whereSql} ORDER BY u.created_at DESC, u.username ASC LIMIT ? OFFSET ?`)
    .bind(...binds, limit, offset).all();

  return json({
    ok: true,
    total: Number(countRow?.n || 0),
    limit,
    offset,
    scope: actor.role === 'superadmin' ? 'platform' : 'institution',
    users: (rows.results || []).map(mapAdminUser)
  });
}
