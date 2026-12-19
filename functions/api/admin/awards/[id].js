import { json, bad, readJson } from '../../_utils.js';
import { audit } from '../../_auth.js';
import {
  cleanText, cleanCode, cleanCriteria, mapAwardDefinition, requireStaff,
  CATEGORIES, TIERS
} from '../../_enterprise.js';

const DEF_SELECT = `
  SELECT d.*, (SELECT COUNT(*) FROM awards a WHERE a.definition_id = d.id AND a.status = 'active') AS issued_count
  FROM award_definitions d`;

function definitionId(request) {
  return decodeURIComponent(new URL(request.url).pathname.split('/').filter(Boolean).pop() || '');
}

async function loadDefinition(env, request, user) {
  const id = definitionId(request);
  const row = await env.DB.prepare(`${DEF_SELECT} WHERE d.id = ?`).bind(id).first();
  if (!row) return { error: bad('Award definition not found.', 404) };
  if (user.role !== 'superadmin' && row.institution_id !== user.institutionId) {
    return { error: bad('You do not manage this award.', 403) };
  }
  return { def: row };
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const found = await loadDefinition(env, request, staff.user);
  if (found.error) return found.error;
  if (staff.user.role === 'instructor') return bad('Only organization administrators can edit award definitions.', 403);
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const name = body.name !== undefined ? cleanText(body.name, 100) : found.def.name;
  if (name.length < 2) return bad('Enter a name for the award.');
  const code = body.code !== undefined ? cleanCode(body.code, found.def.code) : found.def.code;
  if (code.length < 2) return bad('Enter a short code for the award.');
  const duplicate = await env.DB.prepare(
    "SELECT id FROM award_definitions WHERE code = ? AND id <> ? AND COALESCE(institution_id, '') = ?"
  ).bind(code, found.def.id, found.def.institution_id || '').first();
  if (duplicate) return bad('That code is already used.', 409);
  const category = body.category !== undefined ? (CATEGORIES.includes(body.category) ? body.category : 'award') : found.def.category;
  const tier = body.tier !== undefined ? (TIERS.includes(body.tier) ? body.tier : 'bronze') : found.def.tier;
  const status = body.status === 'disabled' || body.status === 'archived' ? body.status : (body.status === 'active' ? 'active' : found.def.status);
  let criteria = null;
  if (body.criteria !== undefined) {
    criteria = cleanCriteria(body.criteria);
    if (criteria.error) return bad(criteria.error);
  }
  await env.DB.prepare(
    `UPDATE award_definitions SET name=?, code=?, description=?, category=?, tier=?, criteria_json=?, status=?, updated_at=datetime('now')
     WHERE id = ?`
  ).bind(
    name, code,
    body.description !== undefined ? cleanText(body.description, 400) : found.def.description || '',
    category, tier,
    criteria ? JSON.stringify(criteria.value) : found.def.criteria_json,
    status, found.def.id
  ).run();
  await audit(env, request, staff.user, 'award.definition.update', { institutionId: found.def.institution_id || null, targetType: 'award_definition', targetId: found.def.id, details: { code, status } });
  const row = await env.DB.prepare(`${DEF_SELECT} WHERE d.id = ?`).bind(found.def.id).first();
  return json({ ok: true, definition: mapAwardDefinition(row) });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const staff = await requireStaff(env, request);
  if (staff.error) return staff.error;
  const found = await loadDefinition(env, request, staff.user);
  if (found.error) return found.error;
  if (staff.user.role === 'instructor') return bad('Only organization administrators can delete award definitions.', 403);
  const issued = await env.DB.prepare("SELECT COUNT(*) AS n FROM awards WHERE definition_id = ? AND status = 'active'").bind(found.def.id).first();
  if (Number(issued?.n || 0) > 0) return bad('Revoke or delete issued awards before deleting this definition.', 409);
  await env.DB.prepare('DELETE FROM award_definitions WHERE id = ?').bind(found.def.id).run();
  await audit(env, request, staff.user, 'award.definition.delete', { institutionId: found.def.institution_id || null, targetType: 'award_definition', targetId: found.def.id });
  return json({ ok: true });
}
