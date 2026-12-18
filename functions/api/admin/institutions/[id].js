import { json, bad, readJson } from '../../_utils.js';
import { audit } from '../../_auth.js';
import {
  requireAdmin, parseBool, normalizeDomains, checkDomainConflicts, uniqueInstitutionSlug,
  institutionSummary, cleanInstitutionName, cleanSeatLimit, replaceInstitutionDomains, INSTITUTION_PLANS
} from '../../_admin.js';

function sameArray(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  if (auth.user.role !== 'superadmin' && auth.user.institutionId !== params.id) {
    return bad('You do not have access to this institution.', 403);
  }
  const row = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(params.id).first();
  if (!row) return bad('Institution not found.', 404);
  return json({ ok: true, institution: await institutionSummary(env, row) });
}

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const row = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(params.id).first();
  if (!row) return bad('Institution not found.', 404);
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const name = body.name !== undefined ? cleanInstitutionName(body.name) : row.name;
  if (name.length < 2) return bad('Institution name must be 2–100 characters.');
  const plan = body.plan !== undefined ? String(body.plan || '').trim().toLowerCase() : row.plan;
  if (!INSTITUTION_PLANS.includes(plan)) return bad('Plan must be "institution" or "enterprise".');
  const status = body.status !== undefined ? String(body.status || '').trim().toLowerCase() : (row.status || 'active');
  if (!['active', 'suspended'].includes(status)) return bad('Status must be "active" or "suspended".');
  const planChanged = plan !== row.plan;

  let seatValue = row.seat_limit === null || row.seat_limit === undefined ? null : Number(row.seat_limit);
  if (body.seatLimit !== undefined) {
    const seats = cleanSeatLimit(body.seatLimit, plan);
    if (seats.error) return bad(seats.error);
    seatValue = seats.value;
  } else if (planChanged) {
    seatValue = plan === 'institution' ? 100 : null;
  }
  if (plan === 'institution' && (seatValue === null || seatValue === undefined)) seatValue = 100;

  const currentMembers = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE institution_id = ?').bind(row.id).first())?.n || 0);
  if (seatValue !== null && seatValue < currentMembers) {
    return bad(`Seat limit (${seatValue}) is below the current member count (${currentMembers}). Remove members first or choose a higher limit.`);
  }

  let ssoRequired = body.ssoRequired !== undefined ? parseBool(body.ssoRequired, false) : !!row.sso_required;
  if (plan !== 'enterprise') {
    if (body.ssoRequired !== undefined && parseBool(body.ssoRequired, false)) {
      return bad('SSO-only sign-in requires the Enterprise plan.');
    }
    ssoRequired = false;
  }
  const allowDomainJoin = body.allowDomainJoin !== undefined ? parseBool(body.allowDomainJoin, true) : !!row.allow_domain_join;

  const slug = body.slug !== undefined && String(body.slug || '').trim()
    ? await uniqueInstitutionSlug(env, body.slug, row.id)
    : row.slug;

  let domains = null;
  if (body.domains !== undefined) {
    const parsed = normalizeDomains(body.domains);
    if (parsed.error) return bad(parsed.error);
    const conflicts = await checkDomainConflicts(env, parsed.domains, row.id);
    if (conflicts.error) return bad(conflicts.error, 409);
    domains = parsed.domains;
  }

  const oldDomainsRows = await env.DB.prepare('SELECT domain FROM institution_domains WHERE institution_id = ? ORDER BY domain').bind(row.id).all();
  const oldDomains = (oldDomainsRows.results || []).map((d) => d.domain);

  try {
    await env.DB.prepare(
      `UPDATE institutions SET name = ?, slug = ?, plan = ?, status = ?, seat_limit = ?, sso_required = ?, allow_domain_join = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).bind(name, slug, plan, status, seatValue, ssoRequired ? 1 : 0, allowDomainJoin ? 1 : 0, row.id).run();
    if (domains !== null) await replaceInstitutionDomains(env, row.id, domains);
  } catch (err) {
    const msg = String(err?.message || '');
    if (/UNIQUE|constraint/i.test(msg)) return bad('A domain or institution slug is already in use.', 409);
    return bad('Could not update institution.', 500);
  }

  // Turning on SSO-only enforcement signs out existing password sessions for members.
  if (ssoRequired && !row.sso_required) {
    await env.DB.prepare(
      'DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE institution_id = ?)'
    ).bind(row.id).run().catch(() => {});
  }

  const changes = {};
  if (name !== row.name) changes.name = { from: row.name, to: name };
  if (slug !== row.slug) changes.slug = { from: row.slug, to: slug };
  if (plan !== row.plan) changes.plan = { from: row.plan, to: plan };
  if (status !== (row.status || 'active')) changes.status = { from: row.status || 'active', to: status };
  if (seatValue !== (row.seat_limit === null || row.seat_limit === undefined ? null : Number(row.seat_limit))) {
    changes.seatLimit = { from: row.seat_limit === undefined ? null : row.seat_limit, to: seatValue };
  }
  if (ssoRequired !== !!row.sso_required) changes.ssoRequired = { from: !!row.sso_required, to: ssoRequired };
  if (allowDomainJoin !== !!row.allow_domain_join) changes.allowDomainJoin = { from: !!row.allow_domain_join, to: allowDomainJoin };
  if (domains !== null && !sameArray(oldDomains, domains)) changes.domains = { from: oldDomains, to: domains };

  await audit(env, request, actor, 'institution.updated', {
    institutionId: row.id, targetType: 'institution', targetId: row.id, details: { name, changes }
  });
  if (plan !== row.plan) {
    await audit(env, request, actor, 'institution.plan_changed', {
      institutionId: row.id, targetType: 'institution', targetId: row.id, details: { from: row.plan, to: plan }
    });
  }
  const updated = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(row.id).first();
  return json({ ok: true, institution: await institutionSummary(env, updated) });
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const row = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(params.id).first();
  if (!row) return bad('Institution not found.', 404);
  const users = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE institution_id = ?').bind(row.id).first())?.n || 0);
  const classes = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM classes WHERE institution_id = ?').bind(row.id).first())?.n || 0);
  const assignments = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM assignments WHERE institution_id = ?').bind(row.id).first())?.n || 0);
  if (users > 0 || classes > 0 || assignments > 0) {
    return bad('This institution still has members, classes, or assignments. Suspend it instead of deleting it.', 409);
  }
  await env.DB.prepare('DELETE FROM institutions WHERE id = ?').bind(row.id).run();
  await audit(env, request, auth.user, 'institution.deleted', {
    institutionId: row.id, targetType: 'institution', targetId: row.id, details: { name: row.name, slug: row.slug, plan: row.plan }
  });
  return json({ ok: true });
}
