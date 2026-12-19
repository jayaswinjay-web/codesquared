/* Shared helpers for batches, awards and certificates.
 * All records are scoped to D1 institutions and written only by staff. */
import { bad, uid, randomToken } from './_utils.js';
import { requireUser, isSuper, isOrgAdmin } from './_auth.js';
import { requireStaffContext, staffInstitution, getClassAccess, parseJsonObject } from './_org.js';

export const CATEGORIES = ['medal', 'honour', 'award'];
export const TIERS = ['bronze', 'silver', 'gold', 'platinum'];
export const BATCH_STATUSES = ['active', 'archived'];

export function cleanText(value, max = 120) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function cleanCode(value, fallback = '') {
  const code = String(value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  return code || fallback;
}

export function cleanDate(value) {
  const s = String(value || '').trim();
  if (!s) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { error: 'Date must be YYYY-MM-DD.' };
  const t = Date.parse(s + 'T00:00:00Z');
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== s) return { error: 'Date is not valid.' };
  return { value: s };
}

export function cleanCriteria(input) {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = {};
  for (const key of ['solvedMin', 'xpMin', 'streakMin']) {
    if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') {
      const n = Number(raw[key]);
      if (!Number.isFinite(n) || n < 0 || n > 1000000) return { error: 'Criteria numbers must be between 0 and 1,000,000.' };
      out[key] = Math.floor(n);
    }
  }
  if (raw.trackId !== undefined) {
    const trackId = cleanText(raw.trackId, 40);
    if (trackId) out.trackId = trackId;
  }
  if (raw.problemIds !== undefined) {
    let ids = Array.isArray(raw.problemIds) ? raw.problemIds : String(raw.problemIds).split(/[\s,;]+/);
    ids = ids.map((id) => cleanText(id, 40)).filter(Boolean).slice(0, 100);
    if (ids.length) out.problemIds = [...new Set(ids)];
  }
  return { value: out };
}

export function matchesCriteria(progress, criteria) {
  const c = criteria && typeof criteria === 'object' ? criteria : {};
  const solved = progress && progress.solved && typeof progress.solved === 'object' ? progress.solved : {};
  const solvedCount = Object.keys(solved).length;
  if (c.solvedMin !== undefined && solvedCount < Number(c.solvedMin)) return false;
  if (c.xpMin !== undefined && Number(progress?.xp || 0) < Number(c.xpMin)) return false;
  if (c.streakMin !== undefined && Number(progress?.streak || 0) < Number(c.streakMin)) return false;
  if (Array.isArray(c.problemIds) && c.problemIds.length) {
    if (!c.problemIds.every((id) => Object.prototype.hasOwnProperty.call(solved, id))) return false;
  }
  // trackId is guidance for staff, not a verified server-side lesson record.
  return true;
}

export async function loadProgressMap(env, userIds) {
  const map = new Map();
  const ids = [...new Set(userIds)].filter(Boolean).slice(0, 1000);
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const placeholders = chunk.map(() => '?').join(',');
    const rows = await env.DB.prepare(
      `SELECT user_id, solved_json, xp, streak FROM progress WHERE user_id IN (${placeholders})`
    ).bind(...chunk).all();
    for (const row of rows.results || []) {
      const solved = parseJsonObject(row.solved_json);
      map.set(row.user_id, { solved, xp: Number(row.xp || 0), streak: Number(row.streak || 0) });
    }
  }
  for (const id of ids) if (!map.has(id)) map.set(id, { solved: {}, xp: 0, streak: 0 });
  return map;
}

export function mapBatch(row) {
  if (!row) return null;
  return {
    id: row.id, institutionId: row.institution_id, classId: row.class_id || null,
    name: row.name, code: row.code, description: row.description || '',
    startDate: row.start_date || null, endDate: row.end_date || null,
    status: row.status || 'active', createdBy: row.created_by || null,
    createdAt: row.created_at, updatedAt: row.updated_at,
    memberCount: Number(row.member_count || 0), className: row.class_name || null,
    awardCount: Number(row.award_count || 0), certificateCount: Number(row.certificate_count || 0)
  };
}

export function mapAwardDefinition(row) {
  if (!row) return null;
  let criteria = {};
  try { const v = JSON.parse(row.criteria_json || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) criteria = v; } catch (_) {}
  return {
    id: row.id, institutionId: row.institution_id || null, code: row.code,
    name: row.name, description: row.description || '', category: row.category || 'award',
    tier: row.tier || 'bronze', criteria, status: row.status || 'active',
    createdBy: row.created_by || null, createdAt: row.created_at, updatedAt: row.updated_at,
    issuedCount: Number(row.issued_count || 0)
  };
}

export function mapAward(row) {
  if (!row) return null;
  let evidence = {};
  try { const v = JSON.parse(row.evidence_json || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) evidence = v; } catch (_) {}
  return {
    id: row.id, definitionId: row.definition_id, code: row.code || '', name: row.name || '',
    description: row.description || '', category: row.category || 'award', tier: row.tier || 'bronze',
    userId: row.user_id, username: row.username || '', displayName: row.display_name || row.username || '',
    institutionId: row.institution_id || null, batchId: row.batch_id || null,
    batchName: row.batch_name || null, note: row.note || '', evidence,
    status: row.status || 'active', issuedBy: row.issued_by || null,
    issuedAt: row.issued_at, revokedAt: row.revoked_at || null
  };
}

export function mapCertificate(row) {
  if (!row) return null;
  let evidence = {};
  try { const v = JSON.parse(row.evidence_json || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) evidence = v; } catch (_) {}
  return {
    id: row.id, verificationCode: row.verification_code, userId: row.user_id,
    username: row.username || '', displayName: row.display_name || row.username || '',
    institutionId: row.institution_id || null, institutionName: row.institution_name || null,
    batchId: row.batch_id || null, batchName: row.batch_name || null,
    title: row.title, trackId: row.track_id || null, evidence,
    status: row.status || 'active', issuedBy: row.issued_by || null,
    issuedAt: row.issued_at, revokedAt: row.revoked_at || null
  };
}

export async function requireStaff(env, request, opts = {}) {
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth;
  const ctx = await requireStaffContext(env, request, auth.user);
  if (ctx.error) return ctx;
  if (opts.requirePlan && ctx.limits.maxClassesPerTeacher === 0) {
    return { error: bad('Batch tools require an Institution or Enterprise plan.', 402) };
  }
  return { user: auth.user, ...ctx };
}

export async function resolveInstitutionId(env, request, user) {
  if (isSuper(user)) {
    return new URL(request.url).searchParams.get('institutionId') || user.institutionId || null;
  }
  return user.institutionId || null;
}

export async function getBatchForStaff(env, request, user, batchId) {
  const instId = await resolveInstitutionId(env, request, user);
  if (!instId) return { error: bad('Select an institution first.', 400) };
  const row = await env.DB.prepare('SELECT * FROM batches WHERE id = ? AND institution_id = ?').bind(batchId, instId).first();
  if (!row) return { error: bad('Batch not found.', 404) };
  if (user.role === 'instructor') {
    if (!row.class_id) return { error: bad('Only organization administrators can manage institution-wide batches.', 403) };
    const access = await getClassAccess(env, user, row.class_id);
    if (access.error) return { error: bad('You do not manage this batch.', 403) };
  }
  return { batch: row, institutionId: instId };
}

export async function getBatchForMember(env, user, batchId) {
  const row = await env.DB.prepare(
    `SELECT b.*, i.name AS institution_name
     FROM batches b JOIN institutions i ON i.id = b.institution_id
     JOIN batch_members bm ON bm.batch_id = b.id
     WHERE b.id = ? AND bm.user_id = ?`
  ).bind(batchId, user.id).first();
  if (!row) return { error: bad('Batch not found or you are not a member.', 404) };
  return { batch: row };
}

export function issueCode() {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (const b of bytes) code += alphabet[b % alphabet.length];
  return code.slice(0, 4) + '-' + code.slice(4);
}

export async function ensureUniqueIssueCode(env) {
  for (let i = 0; i < 20; i++) {
    const code = issueCode();
    const row = await env.DB.prepare('SELECT id FROM certificates WHERE verification_code = ?').bind(code).first();
    if (!row) return code;
  }
  return 'CS-' + randomToken(6).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export async function staffUserIds(env, institutionId, input) {
  let ids = [];
  if (Array.isArray(input)) ids = input;
  else if (typeof input === 'string') ids = input.split(/[\s,;]+/);
  ids = ids.map((v) => cleanText(v, 120)).filter(Boolean).slice(0, 500);
  const out = [];
  for (const value of ids) {
    const row = /^[A-Za-z0-9_-]{1,64}$/.test(value)
      ? (await env.DB.prepare('SELECT id FROM users WHERE id = ? AND institution_id = ?').bind(value, institutionId).first())
        || (value.length <= 24
          ? await env.DB.prepare('SELECT id FROM users WHERE username = ? AND institution_id = ?').bind(value.toLowerCase(), institutionId).first()
          : null)
      : await env.DB.prepare('SELECT id FROM users WHERE email = ? AND institution_id = ?').bind(value.toLowerCase(), institutionId).first();
    if (row && !out.includes(row.id)) out.push(row.id);
  }
  return out;
}

export { uid, isSuper, isOrgAdmin, getClassAccess };
