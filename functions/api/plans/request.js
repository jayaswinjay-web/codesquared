import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const plan = String(body.plan || '').trim().toLowerCase();
  if (!['student_india', 'institution', 'enterprise'].includes(plan)) {
    return bad('Choose the Student (India), Institution or Enterprise plan. The Single User plan is free and already included.');
  }
  const isOrgUpgrade = user.role === 'org_admin' && !!user.institutionId;
  if (user.institutionId && !isOrgUpgrade) {
    return bad('Your account belongs to an institution. Ask your organization admin to request a plan change from the admin console.', 403);
  }
  if (plan === 'student_india' && (isOrgUpgrade || user.role === 'superadmin')) {
    return bad('The Student (India) plan is for individual student accounts.', 403);
  }
  const organizationName = String(body.organizationName || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const note = String(body.note || '').trim().slice(0, 500);
  if (plan !== 'student_india' && !isOrgUpgrade && organizationName.length < 2) return bad('Organization name is required (2–80 characters).');
  if (isOrgUpgrade) {
    if (plan !== 'enterprise') return bad('Organization admins can request an upgrade to the Enterprise plan. Institution plan changes are handled while a request is pending.', 400);
    if (user.institutionPlan === 'enterprise') return bad('Your institution is already on the Enterprise plan.', 409);
  }

  const pending = await env.DB.prepare(
    "SELECT id FROM plan_requests WHERE user_id = ? AND requested_plan = ? AND status = 'pending' AND COALESCE(institution_id, '') = ?"
  ).bind(user.id, plan, isOrgUpgrade ? user.institutionId : '').first();
  if (pending) return bad('You already have a pending request for this plan.', 409);

  const id = uid();
  const storedOrg = plan === 'student_india'
    ? 'Individual learner'
    : (isOrgUpgrade ? (user.institutionName || organizationName) : organizationName);
  await env.DB.prepare(
    "INSERT INTO plan_requests (id, user_id, institution_id, requested_plan, organization_name, note) VALUES (?,?,?,?,?,?)"
  ).bind(id, user.id, isOrgUpgrade ? user.institutionId : null, plan, storedOrg, note).run();
  await audit(env, request, user, 'plan.requested', {
    targetType: 'plan_request', targetId: id,
    institutionId: isOrgUpgrade ? user.institutionId : undefined,
    details: { plan, organizationName: storedOrg, orgUpgrade: isOrgUpgrade }
  });
  return json({ ok: true, request: { id, plan, organizationName: storedOrg, status: 'pending' } }, 201);
}
