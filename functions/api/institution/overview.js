import { json, bad } from '../_utils.js';
import { requireUser, getSettings, truthy, getInstitution, planLimits } from '../_auth.js';
import { STAFF_ROLES, requireStaffContext } from '../_org.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  if (!user.permissions.includes('teacher')) return bad('Staff access required.', 403);

  // Platform administrators without an institution can list institutions to pick from.
  if (user.role === 'superadmin' && !user.institutionId && !new URL(request.url).searchParams.get('institutionId')) {
    const rows = await env.DB.prepare(
      `SELECT i.*, (SELECT COUNT(*) FROM users u WHERE u.institution_id = i.id) AS seats_used,
              (SELECT COUNT(*) FROM classes c WHERE c.institution_id = i.id) AS class_count
       FROM institutions i ORDER BY i.created_at DESC LIMIT 200`
    ).all();
    return json({
      ok: true, selectInstitution: true,
      institutions: (rows.results || []).map((i) => ({
        id: i.id, name: i.name, slug: i.slug, plan: i.plan, status: i.status,
        seatLimit: i.seat_limit, seatsUsed: Number(i.seats_used || 0), classCount: Number(i.class_count || 0)
      }))
    });
  }

  const ctx = await requireStaffContext(env, request, user);
  if (ctx.error) return ctx.error;
  const inst = ctx.institution;

  const members = await env.DB.prepare(
    "SELECT COUNT(*) AS n, SUM(CASE WHEN role IN ('org_admin','instructor') THEN 1 ELSE 0 END) AS staff FROM users WHERE institution_id = ?"
  ).bind(inst.id).first();
  const classes = await env.DB.prepare('SELECT COUNT(*) AS n FROM classes WHERE institution_id = ?').bind(inst.id).first();
  const assignments = await env.DB.prepare('SELECT COUNT(*) AS n FROM assignments WHERE institution_id = ?').bind(inst.id).first();
  const avg = await env.DB.prepare(
    'SELECT COALESCE(AVG(COALESCE(p.xp, 0)), 0) AS xp FROM users u LEFT JOIN progress p ON p.user_id = u.id WHERE u.institution_id = ?'
  ).bind(inst.id).first();
  const domains = await env.DB.prepare('SELECT domain FROM institution_domains WHERE institution_id = ? ORDER BY domain').bind(inst.id).all();
  const settings = await getSettings(env);
  const limits = planLimits(inst.plan);

  return json({
    ok: true,
    selectInstitution: false,
    institution: {
      id: inst.id, name: inst.name, slug: inst.slug, plan: inst.plan, status: inst.status,
      seatLimit: inst.seat_limit, seatsUsed: Number(members?.n || 0), staffCount: Number(members?.staff || 0),
      ssoRequired: !!inst.sso_required, allowDomainJoin: !!inst.allow_domain_join,
      domains: (domains.results || []).map((d) => d.domain),
      createdAt: inst.created_at
    },
    limits: { ...limits },
    stats: {
      members: Number(members?.n || 0), staff: Number(members?.staff || 0),
      classes: Number(classes?.n || 0), assignments: Number(assignments?.n || 0),
      averageXp: Math.round(Number(avg?.xp || 0))
    },
    ssoEnabled: env.DB ? !!(env.CF_ACCESS_AUD || env.OIDC_CLIENT_ID) : false,
    domainAutoJoinEnabled: truthy(settings.allow_domain_autojoin)
  });
}
