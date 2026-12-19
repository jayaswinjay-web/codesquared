import { json, bad, readJson, uid } from '../_utils.js';
import { audit } from '../_auth.js';
import {
  cleanText, cleanCode, cleanCriteria, mapAwardDefinition, mapAward, requireStaff,
  resolveInstitutionId, CATEGORIES, TIERS, loadProgressMap, matchesCriteria
} from '../_enterprise.js';

const DEF_SELECT = `
  SELECT d.*, (SELECT COUNT(*) FROM awards a WHERE a.definition_id = d.id AND a.status = 'active') AS issued_count
  FROM award_definitions d`;

const AWARD_SELECT = `
  SELECT a.*, d.code, d.name, d.description, d.category, d.tier,
         u.username, u.display_name, b.name AS batch_name
  FROM awards a
  JOIN award_definitions d ON d.id = a.definition_id
  JOIN users u ON u.id = a.user_id
  LEFT JOIN batches b ON b.id = a.batch_id`;

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const url = new URL(request.url);
  const instId = staff.user.role === 'superadmin'
    ? url.searchParams.get('institutionId') || null
    : staff.user.institutionId;
  let defs;
  if (staff.user.role === 'superadmin' && !instId) {
    defs = await env.DB.prepare(`${DEF_SELECT} ORDER BY d.category, d.tier, d.name LIMIT 500`).all();
  } else {
    defs = await env.DB.prepare(`${DEF_SELECT} WHERE d.institution_id = ? OR d.institution_id IS NULL ORDER BY d.category, d.tier, d.name LIMIT 500`)
      .bind(instId).all();
  }
  let awards;
  if (staff.user.role === 'superadmin' && !instId) {
    awards = await env.DB.prepare(`${AWARD_SELECT} ORDER BY a.issued_at DESC LIMIT 500`).all();
  } else {
    awards = await env.DB.prepare(`${AWARD_SELECT} WHERE a.institution_id = ? ORDER BY a.issued_at DESC LIMIT 500`).bind(instId).all();
  }
  const progressMap = await loadProgressMap(env, (awards.results || []).map((a) => a.user_id));
  const issued = (awards.results || []).map((a) => ({ ...mapAward(a), progress: progressMap.get(a.user_id) || null }));
  return json({
    ok: true,
    institutionId: instId,
    definitions: (defs.results || []).map(mapAwardDefinition),
    awards: issued,
    canCreateGlobal: staff.user.role === 'superadmin'
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  if (staff.user.role === 'instructor') return bad('Only organization administrators can create award definitions.', 403);
  const name = cleanText(body.name, 100);
  const code = cleanCode(body.code, name.replace(/[^A-Za-z0-9]+/g, '').slice(0, 12).toUpperCase());
  if (name.length < 2) return bad('Enter a name for the award.');
  if (code.length < 2) return bad('Enter a short code for the award.');
  const category = CATEGORIES.includes(body.category) ? body.category : 'award';
  const tier = TIERS.includes(body.tier) ? body.tier : 'bronze';
  const criteria = cleanCriteria(body.criteria);
  if (criteria.error) return bad(criteria.error);
  let institutionId = staff.user.role === 'superadmin' ? await resolveInstitutionId(env, request, staff.user) : staff.user.institutionId;
  if (body.global === true || body.scope === 'global') {
    if (staff.user.role !== 'superadmin') return bad('Only a super admin can create platform-wide awards.', 403);
    institutionId = null;
  }
  if (!institutionId && staff.user.role !== 'superadmin') return bad('Your account is not assigned to an institution.', 400);
  const dup = institutionId
    ? await env.DB.prepare('SELECT id FROM award_definitions WHERE institution_id = ? AND code = ?').bind(institutionId, code).first()
    : await env.DB.prepare('SELECT id FROM award_definitions WHERE institution_id IS NULL AND code = ?').bind(code).first();
  if (dup) return bad('That code is already used.', 409);
  const id = uid();
  await env.DB.prepare(
    `INSERT INTO award_definitions (id, institution_id, code, name, description, category, tier, criteria_json, status, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).bind(id, institutionId, code, name, cleanText(body.description, 400), category, tier, JSON.stringify(criteria.value), 'active', staff.user.id).run();
  await audit(env, request, staff.user, 'award.definition.create', { institutionId: institutionId || null, targetType: 'award_definition', targetId: id, details: { code, category, tier } });
  const row = await env.DB.prepare(`${DEF_SELECT} WHERE d.id = ?`).bind(id).first();
  return json({ ok: true, definition: mapAwardDefinition(row) }, 201);
}

export async function eligibility(env, definition, userIds) {
  const progress = await loadProgressMap(env, userIds);
  const eligible = userIds.filter((id) => matchesCriteria(progress.get(id), definition.criteria || {}));
  return { eligible, progress };
}

export async function onRequestPut({ request, env }) {
  return onRequestPost({ request, env });
}
