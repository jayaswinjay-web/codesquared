import { json, bad, readJson, normalizeRole } from '../../_utils.js';
import { ROLES, audit, checkSeatAvailable, getInstitution } from '../../_auth.js';
import { requireAdmin, assertTargetUserAccess, getAdminUserById, mapAdminUser, parseBool } from '../../_admin.js';

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const access = await assertTargetUserAccess(env, auth.user, params.id);
  if (access.error) return access.error;
  return json({ ok: true, user: mapAdminUser(access.target) });
}

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const isSuper = actor.role === 'superadmin';
  const access = await assertTargetUserAccess(env, actor, params.id);
  if (access.error) return access.error;
  const target = access.target;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const currentRole = normalizeRole(target.role);
  const currentStatus = target.status || 'active';
  const currentInst = target.institution_id || null;

  let newRole = currentRole;
  if (body.role !== undefined) {
    const rawRole = String(body.role || '').trim().toLowerCase();
    if (!ROLES.includes(rawRole)) return bad('Role must be one of: superadmin, org_admin, instructor, student.');
    newRole = rawRole;
  }
  let newStatus = currentStatus;
  if (body.status !== undefined) {
    const rawStatus = String(body.status || '').trim().toLowerCase();
    if (!['active', 'disabled'].includes(rawStatus)) return bad('Status must be "active" or "disabled".');
    newStatus = rawStatus;
  }
  const unlock = parseBool(body.unlock, false);

  let newInst = currentInst;
  if (body.institutionId !== undefined) {
    if (!isSuper) return bad('Only a super admin can move users between institutions.', 403);
    const raw = body.institutionId === null ? '' : String(body.institutionId).trim();
    newInst = (!raw || raw === 'none') ? null : raw;
  }

  // Organization admins may only manage students and instructors in their own institution.
  if (!isSuper) {
    if (!['student', 'instructor'].includes(newRole)) {
      return bad('Organization admins can only assign student or instructor roles.', 403);
    }
    if (newInst !== currentInst) return bad('You cannot move users between institutions.', 403);
  }

  if (target.id === actor.id) {
    if (newRole !== 'superadmin' || newStatus !== 'active') {
      return bad('You cannot demote or disable your own super admin account. Ask another super admin to do that.', 403);
    }
  }

  // Platform rules linking role and institution.
  if (newRole === 'superadmin') {
    newInst = null;
  } else if (newRole === 'org_admin' || newRole === 'instructor') {
    if (!newInst) return bad(`A ${newRole === 'org_admin' ? 'organization admin' : 'teacher'} must belong to an institution. Select an institution first.`);
  }

  // Never leave the platform without an active super admin.
  if (currentRole === 'superadmin' && (newRole !== 'superadmin' || newStatus !== 'active')) {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin' AND status = 'active'").bind().first();
    if (Number(row?.n || 0) <= 1) return bad('At least one active super admin is required.', 409);
  }

  // Validate and check seats when a user is moved into an institution.
  const movingInstitution = newInst !== currentInst && newInst !== null;
  if (newInst !== null) {
    const institution = await getInstitution(env, newInst);
    if (!institution) return bad('Selected institution not found.', 404);
    if (movingInstitution) {
      if (!isSuper && institution.id !== actor.institutionId) return bad('You do not have access to this institution.', 403);
      const seat = await checkSeatAvailable(env, institution);
      if (!seat.ok) return bad(seat.error, 409);
    }
  }

  let fails = Number(target.failed_login_count || 0);
  let lockedUntil = target.locked_until || null;
  if (unlock) {
    fails = 0;
    lockedUntil = null;
  }

  await env.DB.prepare(
    `UPDATE users SET role = ?, institution_id = ?, status = ?, failed_login_count = ?, locked_until = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).bind(newRole, newInst, newStatus, fails, lockedUntil, target.id).run();

  if (newStatus !== 'active') {
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id).run().catch(() => {});
  }

  const changes = {};
  if (newRole !== currentRole) changes.role = { from: currentRole, to: newRole };
  if (newStatus !== currentStatus) changes.status = { from: currentStatus, to: newStatus };
  if (newInst !== currentInst) changes.institutionId = { from: currentInst, to: newInst };
  if (unlock) changes.unlocked = true;

  await audit(env, request, actor, 'user.updated', {
    institutionId: newInst || currentInst || undefined,
    targetType: 'user', targetId: target.id,
    details: { username: target.username, changes }
  });
  if (newRole !== currentRole) {
    await audit(env, request, actor, 'user.role_changed', {
      institutionId: newInst || currentInst || undefined,
      targetType: 'user', targetId: target.id, details: { username: target.username, from: currentRole, to: newRole }
    });
  }

  const updated = await getAdminUserById(env, target.id);
  return json({ ok: true, user: mapAdminUser(updated) });
}
