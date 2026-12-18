import { json, bad, readJson, uid, normalizeRole } from '../../_utils.js';
import { audit } from '../../_auth.js';
import { requireAdmin, cleanInstitutionName, uniqueInstitutionSlug } from '../../_admin.js';

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const action = String(body.action || '').trim().toLowerCase();
  if (!['approve', 'reject'].includes(action)) return bad('Action must be "approve" or "reject".');

  const reqRow = await env.DB.prepare(
    `SELECT pr.*, u.username, u.display_name, u.email, u.role AS user_role, u.status AS user_status,
            u.institution_id AS user_institution_id
     FROM plan_requests pr JOIN users u ON u.id = pr.user_id WHERE pr.id = ?`
  ).bind(params.id).first();
  if (!reqRow) return bad('Plan request not found.', 404);
  if (reqRow.status !== 'pending') return bad('This plan request has already been reviewed.', 409);
  const newPlan = String(reqRow.requested_plan || '').trim().toLowerCase();
  if (!['institution', 'enterprise'].includes(newPlan)) return bad('The requested plan is not valid.', 400);

  if (action === 'reject') {
    const res = await env.DB.prepare(
      "UPDATE plan_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND status = 'pending'"
    ).bind(actor.id, reqRow.id).run();
    if (!res.meta?.changes) return bad('This plan request was already reviewed.', 409);
    await audit(env, request, actor, 'plan_request.rejected', {
      institutionId: reqRow.institution_id || undefined, targetType: 'plan_request', targetId: reqRow.id,
      details: { plan: newPlan, organizationName: reqRow.organization_name, userId: reqRow.user_id, username: reqRow.username }
    });
    return json({ ok: true, request: { id: reqRow.id, status: 'rejected', requestedPlan: newPlan } });
  }

  let institutionId = reqRow.institution_id || null;
  if (institutionId) {
    const inst = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(institutionId).first();
    if (!inst) return bad('The institution for this request no longer exists.', 404);
    const members = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE institution_id = ?').bind(inst.id).first())?.n || 0);
    let newSeatLimit;
    if (newPlan === 'enterprise') {
      newSeatLimit = null;
    } else {
      newSeatLimit = inst.seat_limit === null || inst.seat_limit === undefined ? 100 : Number(inst.seat_limit);
      if (members > newSeatLimit) {
        return bad(`This institution has ${members} members, which exceeds the Institution plan seat limit (${newSeatLimit}). Adjust seats after approval or keep Enterprise.`, 409);
      }
    }
    await env.DB.prepare(
      "UPDATE institutions SET plan = ?, seat_limit = ?, updated_at = datetime('now') WHERE id = ?"
    ).bind(newPlan, newSeatLimit, inst.id).run();
    const res = await env.DB.prepare(
      "UPDATE plan_requests SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND status = 'pending'"
    ).bind(actor.id, reqRow.id).run();
    if (!res.meta?.changes) return bad('This plan request was already reviewed.', 409);
    if (inst.plan !== newPlan) {
      await audit(env, request, actor, 'institution.plan_changed', {
        institutionId: inst.id, targetType: 'institution', targetId: inst.id,
        details: { from: inst.plan, to: newPlan, viaPlanRequest: reqRow.id, seatLimit: newSeatLimit }
      });
    }
    await audit(env, request, actor, 'plan_request.approved', {
      institutionId: inst.id, targetType: 'plan_request', targetId: reqRow.id,
      details: { plan: newPlan, organizationName: reqRow.organization_name, userId: reqRow.user_id, username: reqRow.username, institutionId: inst.id }
    });
    return json({ ok: true, request: { id: reqRow.id, status: 'approved', requestedPlan: newPlan, institutionId: inst.id }, institutionId: inst.id });
  }

  // Individual request: create a new institution and make the requester its organization admin.
  if (reqRow.user_institution_id) {
    return bad('The requesting user already belongs to an institution. Ask their organization admin to request the plan change from the admin console.', 409);
  }
  if (reqRow.user_status !== 'active') return bad('The requesting user account is not active.', 409);
  if (normalizeRole(reqRow.user_role) === 'superadmin') {
    return bad('Super admin accounts cannot be converted into organization admins through a plan request.', 409);
  }
  const orgName = cleanInstitutionName(reqRow.organization_name || `${reqRow.display_name || reqRow.username}'s organization`);
  if (orgName.length < 2) return bad('The organization name on this request is too short.', 400);

  const newInstitutionId = uid();
  const slug = await uniqueInstitutionSlug(env, orgName);
  const seatLimit = newPlan === 'enterprise' ? null : 100;
  await env.DB.prepare(
    `INSERT INTO institutions (id, name, slug, plan, status, seat_limit, sso_required, allow_domain_join, created_by)
     VALUES (?,?,?,?, 'active', ?, 0, 1, ?)`
  ).bind(newInstitutionId, orgName, slug, newPlan, seatLimit, actor.id).run();
  institutionId = newInstitutionId;

  await env.DB.prepare("UPDATE users SET institution_id = ?, role = 'org_admin', updated_at = datetime('now') WHERE id = ?")
    .bind(institutionId, reqRow.user_id).run();
  const res = await env.DB.prepare(
    "UPDATE plan_requests SET status = 'approved', institution_id = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND status = 'pending'"
  ).bind(institutionId, actor.id, reqRow.id).run();
  if (!res.meta?.changes) return bad('This plan request was already reviewed.', 409);

  const oldRole = normalizeRole(reqRow.user_role);
  await audit(env, request, actor, 'institution.created', {
    institutionId, targetType: 'institution', targetId: institutionId,
    details: { name: orgName, slug, plan: newPlan, seatLimit, viaPlanRequest: reqRow.id, adminAssigned: reqRow.username }
  });
  if (oldRole !== 'org_admin') {
    await audit(env, request, actor, 'user.role_changed', {
      institutionId, targetType: 'user', targetId: reqRow.user_id,
      details: { username: reqRow.username, from: oldRole, to: 'org_admin', viaPlanRequest: reqRow.id }
    });
  }
  await audit(env, request, actor, 'plan_request.approved', {
    institutionId, targetType: 'plan_request', targetId: reqRow.id,
    details: { plan: newPlan, organizationName: orgName, userId: reqRow.user_id, username: reqRow.username, institutionId, createdInstitution: true }
  });
  return json({
    ok: true,
    request: { id: reqRow.id, status: 'approved', requestedPlan: newPlan, institutionId },
    institutionId
  });
}
