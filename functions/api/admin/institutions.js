import { json, bad, readJson, uid, normalizeRole } from '../_utils.js';
import { requireAdmin, parseBool, normalizeDomains, checkDomainConflicts, uniqueInstitutionSlug, institutionSummary, cleanInstitutionName, cleanSeatLimit, INSTITUTION_PLANS } from '../_admin.js';
import { audit } from '../_auth.js';

function mapListRow(r, domainsByInst) {
  const seatsUsed = Number(r.seats_used || 0);
  const seatLimit = r.seat_limit === null || r.seat_limit === undefined ? null : Number(r.seat_limit);
  return {
    id: r.id, name: r.name, slug: r.slug, plan: r.plan, status: r.status || 'active',
    seatLimit, seatsUsed, seatsRemaining: seatLimit === null ? null : Math.max(0, seatLimit - seatsUsed),
    ssoRequired: !!r.sso_required, allowDomainJoin: !!r.allow_domain_join,
    domains: domainsByInst.get(r.id) || [],
    classCount: Number(r.class_count || 0), assignmentCount: Number(r.assignment_count || 0),
    pendingInvites: Number(r.pending_invites || 0),
    createdBy: r.created_by || null, createdAt: r.created_at, updatedAt: r.updated_at
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();

  const base = `
    SELECT i.*,
      (SELECT COUNT(*) FROM users u WHERE u.institution_id = i.id) AS seats_used,
      (SELECT COUNT(*) FROM classes c WHERE c.institution_id = i.id) AS class_count,
      (SELECT COUNT(*) FROM assignments a WHERE a.institution_id = i.id) AS assignment_count,
      (SELECT COUNT(*) FROM invites v WHERE v.institution_id = i.id AND v.used_at IS NULL AND v.expires_at > datetime('now')) AS pending_invites
    FROM institutions i`;
  let rows;
  if (user.role === 'superadmin') {
    rows = q
      ? await env.DB.prepare(`${base} WHERE lower(i.name) LIKE ? OR lower(i.slug) LIKE ? ORDER BY i.created_at DESC LIMIT 200`).bind(`%${q}%`, `%${q}%`).all()
      : await env.DB.prepare(`${base} ORDER BY i.created_at DESC LIMIT 200`).all();
  } else {
    if (!user.institutionId) return json({ ok: true, institutions: [] });
    rows = await env.DB.prepare(`${base} WHERE i.id = ?`).bind(user.institutionId).all();
  }
  const list = rows.results || [];
  const ids = list.map((r) => r.id);
  const domainsByInst = new Map();
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const dRows = await env.DB.prepare(
      `SELECT institution_id, domain FROM institution_domains WHERE institution_id IN (${placeholders}) ORDER BY domain`
    ).bind(...ids).all();
    for (const d of dRows.results || []) {
      if (!domainsByInst.has(d.institution_id)) domainsByInst.set(d.institution_id, []);
      domainsByInst.get(d.institution_id).push(d.domain);
    }
  }
  return json({ ok: true, institutions: list.map((r) => mapListRow(r, domainsByInst)) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const name = cleanInstitutionName(body.name);
  if (name.length < 2) return bad('Institution name must be 2–100 characters.');
  const plan = String(body.plan || 'institution').trim().toLowerCase();
  if (!INSTITUTION_PLANS.includes(plan)) return bad('Plan must be "institution" or "enterprise".');
  const seats = cleanSeatLimit(body.seatLimit, plan);
  if (seats.error) return bad(seats.error);
  const domainsRes = normalizeDomains(body.domains === undefined ? '' : body.domains);
  if (domainsRes.error) return bad(domainsRes.error);
  const domains = domainsRes.domains;
  const conflicts = await checkDomainConflicts(env, domains);
  if (conflicts.error) return bad(conflicts.error, 409);
  const ssoRequired = parseBool(body.ssoRequired, false);
  if (ssoRequired && plan !== 'enterprise') return bad('SSO-only sign-in requires the Enterprise plan.');
  const allowDomainJoin = parseBool(body.allowDomainJoin, true);

  let adminUser = null;
  const adminId = String(body.adminUsername || body.admin || '').trim().toLowerCase().slice(0, 120);
  if (adminId) {
    adminUser = adminId.includes('@')
      ? await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(adminId).first()
      : await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(adminId.replace(/[^a-z0-9_]/g, '')).first();
    if (!adminUser) return bad('No account was found for that organization admin username/email. Ask them to register first, then assign the role.', 404);
    if (adminUser.status !== 'active') return bad('That account is disabled and cannot be assigned as organization admin.', 400);
    if (normalizeRole(adminUser.role) === 'superadmin') return bad('A super admin cannot also be assigned as an organization admin.', 400);
  }

  const id = uid();
  const slug = await uniqueInstitutionSlug(env, body.slug || name);
  try {
    await env.DB.prepare(
      `INSERT INTO institutions (id, name, slug, plan, status, seat_limit, sso_required, allow_domain_join, created_by)
       VALUES (?,?,?,?, 'active', ?,?,?,?)`
    ).bind(id, name, slug, plan, seats.value, ssoRequired ? 1 : 0, allowDomainJoin ? 1 : 0, actor.id).run();
    if (domains.length) {
      await env.DB.batch(domains.map((d) =>
        env.DB.prepare('INSERT INTO institution_domains (domain, institution_id) VALUES (?, ?)').bind(d, id)
      ));
    }
  } catch (err) {
    // Clean up any partial create.
    await env.DB.prepare('DELETE FROM institutions WHERE id = ?').bind(id).run().catch(() => {});
    const msg = String(err?.message || '');
    if (/UNIQUE|constraint/i.test(msg)) return bad('A domain or institution slug is already in use. Refresh and try again.', 409);
    return bad('Could not create institution.', 500);
  }

  if (adminUser) {
    await env.DB.prepare("UPDATE users SET institution_id = ?, role = 'org_admin', updated_at = datetime('now') WHERE id = ?")
      .bind(id, adminUser.id).run();
  }

  await audit(env, request, actor, 'institution.created', {
    institutionId: id, targetType: 'institution', targetId: id,
    details: { name, slug, plan, seatLimit: seats.value, domains, ssoRequired, allowDomainJoin, adminAssigned: adminUser ? adminUser.username : null }
  });
  if (adminUser) {
    await audit(env, request, actor, 'user.updated', {
      institutionId: id, targetType: 'user', targetId: adminUser.id,
      details: { username: adminUser.username, changes: { role: 'org_admin', institutionId: id }, reason: 'institution_creator_admin' }
    });
  }
  const row = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(id).first();
  const summary = await institutionSummary(env, row);
  return json({ ok: true, institution: summary }, 201);
}
