import { json, bad } from '../_utils.js';
import { requireAdmin, institutionSummary } from '../_admin.js';
import { ssoStatus } from '../_jwt.js';

function mapAudit(r) {
  let details = {};
  try { const v = JSON.parse(r.details_json || '{}'); details = v && typeof v === 'object' ? v : {}; } catch (_) { details = {}; }
  return {
    id: r.id, actorUserId: r.actor_user_id, actorUsername: r.actor_username || 'system',
    actorRole: r.actor_role || '', institutionId: r.institution_id || null,
    action: r.action, targetType: r.target_type || '', targetId: r.target_id || '',
    details, ip: r.ip || '', userAgent: r.user_agent || '', createdAt: r.created_at
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const sso = ssoStatus(env);

  if (user.role === 'superadmin') {
    const statsRow = await env.DB.prepare(`
      SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM users WHERE status = 'active') AS active_users,
        (SELECT COUNT(*) FROM users WHERE status = 'disabled') AS disabled_users,
        (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
        (SELECT COUNT(*) FROM users WHERE role = 'instructor') AS instructors,
        (SELECT COUNT(*) FROM users WHERE role = 'org_admin') AS org_admins,
        (SELECT COUNT(*) FROM users WHERE role = 'superadmin') AS superadmins,
        (SELECT COUNT(*) FROM institutions) AS institutions,
        (SELECT COUNT(*) FROM institutions WHERE status = 'active') AS active_institutions,
        (SELECT COUNT(*) FROM institutions WHERE status = 'suspended') AS suspended_institutions,
        (SELECT COUNT(*) FROM classes) AS classes,
        (SELECT COUNT(*) FROM assignments) AS assignments,
        (SELECT COUNT(*) FROM submissions) AS submissions,
        (SELECT COUNT(*) FROM plan_requests WHERE status = 'pending') AS pending_plan_requests,
        (SELECT COUNT(*) FROM invites WHERE used_at IS NULL AND expires_at > datetime('now')) AS pending_invites
    `).first();
    const recent = await env.DB.prepare(
      'SELECT * FROM audit_logs ORDER BY created_at DESC, rowid DESC LIMIT 10'
    ).all();
    return json({
      ok: true,
      scope: 'platform',
      stats: {
        users: Number(statsRow?.users || 0), activeUsers: Number(statsRow?.active_users || 0),
        disabledUsers: Number(statsRow?.disabled_users || 0), students: Number(statsRow?.students || 0),
        instructors: Number(statsRow?.instructors || 0), orgAdmins: Number(statsRow?.org_admins || 0),
        superadmins: Number(statsRow?.superadmins || 0), institutions: Number(statsRow?.institutions || 0),
        activeInstitutions: Number(statsRow?.active_institutions || 0),
        suspendedInstitutions: Number(statsRow?.suspended_institutions || 0),
        classes: Number(statsRow?.classes || 0), assignments: Number(statsRow?.assignments || 0),
        submissions: Number(statsRow?.submissions || 0),
        pendingPlanRequests: Number(statsRow?.pending_plan_requests || 0),
        pendingInvites: Number(statsRow?.pending_invites || 0)
      },
      institution: null,
      sso: sso.providers,
      security: {
        turnstileEnabled: !!(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
        signupMode: 'configured in Settings'
      },
      recentAudit: (recent.results || []).map(mapAudit)
    });
  }

  if (!user.institutionId) return bad('Your admin account is not assigned to an institution yet.', 400);
  const inst = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(user.institutionId).first();
  if (!inst) return bad('Institution not found.', 404);
  const summary = await institutionSummary(env, inst);
  const statsRow = await env.DB.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE institution_id = ?) AS users,
      (SELECT COUNT(*) FROM users WHERE institution_id = ? AND status = 'active') AS active_users,
      (SELECT COUNT(*) FROM users WHERE institution_id = ? AND status = 'disabled') AS disabled_users,
      (SELECT COUNT(*) FROM users WHERE institution_id = ? AND role = 'student') AS students,
      (SELECT COUNT(*) FROM users WHERE institution_id = ? AND role = 'instructor') AS instructors,
      (SELECT COUNT(*) FROM users WHERE institution_id = ? AND role = 'org_admin') AS org_admins,
      (SELECT COUNT(*) FROM classes WHERE institution_id = ?) AS classes,
      (SELECT COUNT(*) FROM assignments WHERE institution_id = ?) AS assignments,
      (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.user_id WHERE u.institution_id = ?) AS submissions,
      (SELECT COUNT(*) FROM plan_requests WHERE institution_id = ? AND status = 'pending') AS pending_plan_requests,
      (SELECT COUNT(*) FROM invites WHERE institution_id = ? AND used_at IS NULL AND expires_at > datetime('now')) AS pending_invites
  `).bind(
    inst.id, inst.id, inst.id, inst.id, inst.id, inst.id, inst.id, inst.id, inst.id, inst.id, inst.id
  ).first();
  const recent = await env.DB.prepare(
    'SELECT * FROM audit_logs WHERE institution_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10'
  ).bind(inst.id).all();
  return json({
    ok: true,
    scope: 'institution',
    stats: {
      users: Number(statsRow?.users || 0), activeUsers: Number(statsRow?.active_users || 0),
      disabledUsers: Number(statsRow?.disabled_users || 0), students: Number(statsRow?.students || 0),
      instructors: Number(statsRow?.instructors || 0), orgAdmins: Number(statsRow?.org_admins || 0),
      superadmins: 0, institutions: 1, activeInstitutions: inst.status === 'active' ? 1 : 0,
      suspendedInstitutions: inst.status === 'active' ? 0 : 1,
      classes: Number(statsRow?.classes || 0), assignments: Number(statsRow?.assignments || 0),
      submissions: Number(statsRow?.submissions || 0),
      pendingPlanRequests: Number(statsRow?.pending_plan_requests || 0),
      pendingInvites: Number(statsRow?.pending_invites || 0)
    },
    institution: summary,
    sso: sso.providers,
    security: {
      turnstileEnabled: !!(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
      signupMode: 'managed by platform'
    },
    recentAudit: (recent.results || []).map(mapAudit)
  });
}
