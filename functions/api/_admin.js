/* Shared helpers for platform administration and organization admins. */

import { bad, normalizeRole, cleanEmail } from './_utils.js';
import { ROLE_LABELS, requireUser, getInstitution, planLimits } from './_auth.js';
import { parseJsonObject, parseJsonArray } from './_org.js';

export const PUBLIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'pm.me', 'aol.com', 'mail.com', 'gmx.com', 'gmx.net',
  'yandex.com', 'yandex.ru', 'zoho.com', 'qq.com', '163.com', '126.com', 'foxmail.com',
  'tutanota.com', 'tuta.com', 'fastmail.com', 'hey.com', 'duck.com', 'mail.ru'
]);

export const INSTITUTION_PLANS = ['institution', 'enterprise'];

export async function requireAdmin(env, request, roles = ['superadmin', 'org_admin']) {
  return requireUser(env, request, { roles });
}

export async function requireSuperadmin(env, request) {
  return requireAdmin(env, request, ['superadmin']);
}

export function isPublicEmailDomain(domain) {
  return PUBLIC_EMAIL_DOMAINS.has(String(domain || '').toLowerCase());
}

function validDomain(domain) {
  if (!domain || domain.length > 253 || domain.includes('@')) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (label.length < 1 || label.length > 63) return false;
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) return false;
  }
  const tld = labels[labels.length - 1];
  if (tld.length < 2 || !/[a-z]/.test(tld)) return false;
  return true;
}

/**
 * Normalize a comma/newline separated list (or array) of email domains.
 * Public mailbox providers are rejected so an institution cannot claim gmail.com.
 */
export function normalizeDomains(input) {
  let raw = [];
  if (Array.isArray(input)) raw = input;
  else if (typeof input === 'string') raw = input.split(/[\s,;]+/);
  const out = [];
  for (let item of raw) {
    let d = String(item || '').trim().toLowerCase();
    if (!d) continue;
    d = d.replace(/^https?:\/\//, '').replace(/^@/, '').replace(/[/?#].*$/, '');
    if (!validDomain(d)) return { error: `"${d.slice(0, 80)}" is not a valid email domain.` };
    if (isPublicEmailDomain(d)) return { error: `Public email domain "${d}" cannot be used for institution auto-join or SSO.` };
    if (!out.includes(d)) out.push(d);
    if (out.length > 50) return { error: 'An institution can list up to 50 email domains.' };
  }
  return { domains: out };
}

export function cleanInstitutionName(input) {
  return String(input || '').replace(/\s+/g, ' ').trim().slice(0, 100);
}

export function cleanSeatLimit(value, plan) {
  if (value === null || value === undefined || value === '') {
    return plan === 'institution' ? { value: 100 } : { value: null };
  }
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > 1000000) {
    return { error: 'Seat limit must be a whole number between 1 and 1,000,000, or empty for unlimited (Enterprise).' };
  }
  if (plan === 'institution' && n > 100000) return { error: 'Seat limit looks too large for this plan.' };
  return { value: n };
}

export function parseBool(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

function slugBase(input) {
  return String(input || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'institution';
}

export async function uniqueInstitutionSlug(env, desired, excludeId = null) {
  const base = slugBase(desired);
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`.slice(0, 48);
    const row = excludeId
      ? await env.DB.prepare('SELECT id FROM institutions WHERE slug = ? AND id <> ?').bind(candidate, excludeId).first()
      : await env.DB.prepare('SELECT id FROM institutions WHERE slug = ?').bind(candidate).first();
    if (!row) return candidate;
  }
  return (base.slice(0, 32) + '-' + Date.now().toString(36)).slice(0, 48);
}

export async function institutionSummary(env, row) {
  if (!row) return null;
  const [members, classes, assignments, invites, domains] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE institution_id = ?').bind(row.id).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM classes WHERE institution_id = ?').bind(row.id).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM assignments WHERE institution_id = ?').bind(row.id).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM invites WHERE institution_id = ? AND used_at IS NULL AND expires_at > datetime('now')").bind(row.id).first(),
    env.DB.prepare('SELECT domain FROM institution_domains WHERE institution_id = ? ORDER BY domain').bind(row.id).all()
  ]);
  const seatsUsed = Number(members?.n || 0);
  const seatLimit = row.seat_limit === null || row.seat_limit === undefined ? null : Number(row.seat_limit);
  const limits = planLimits(row.plan);
  return {
    id: row.id, name: row.name, slug: row.slug, plan: row.plan, status: row.status || 'active',
    seatLimit, seatsUsed, seatsRemaining: seatLimit === null ? null : Math.max(0, seatLimit - seatsUsed),
    ssoRequired: !!row.sso_required, allowDomainJoin: !!row.allow_domain_join,
    domains: (domains.results || []).map((d) => d.domain),
    classCount: Number(classes?.n || 0), assignmentCount: Number(assignments?.n || 0),
    pendingInvites: Number(invites?.n || 0),
    limits: { maxClassesPerTeacher: limits.maxClassesPerTeacher, maxStudentsPerClass: limits.maxStudentsPerClass, ssoRequiredAllowed: limits.ssoRequiredAllowed },
    createdBy: row.created_by || null, createdAt: row.created_at, updatedAt: row.updated_at
  };
}

export async function checkDomainConflicts(env, domains, excludeInstitutionId = null) {
  for (const domain of domains) {
    const row = await env.DB.prepare(
      `SELECT d.domain, d.institution_id, i.name AS institution_name
       FROM institution_domains d JOIN institutions i ON i.id = d.institution_id WHERE d.domain = ?`
    ).bind(domain).first();
    if (row && row.institution_id !== excludeInstitutionId) {
      return { error: `Domain "${domain}" is already claimed by ${row.institution_name || 'another institution'}.` };
    }
  }
  return { ok: true };
}

export async function replaceInstitutionDomains(env, institutionId, domains) {
  const statements = [env.DB.prepare('DELETE FROM institution_domains WHERE institution_id = ?').bind(institutionId)];
  for (const d of domains) {
    statements.push(env.DB.prepare('INSERT INTO institution_domains (domain, institution_id) VALUES (?, ?)').bind(d, institutionId));
  }
  if (statements.length === 1) await statements[0].run();
  else await env.DB.batch(statements);
}

/* ---------------- admin user rows ---------------- */

export const ADMIN_USER_SELECT = `
  SELECT u.id, u.username, u.display_name, u.email, u.role, u.status, u.institution_id,
         u.created_at, u.updated_at, u.last_login_at, u.locked_until, u.failed_login_count,
         i.name AS institution_name, i.plan AS institution_plan, i.status AS institution_status,
         p.solved_json, p.xp, p.streak, p.last_active_day,
         (SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id) AS submission_count,
         (SELECT COUNT(*) FROM classes c WHERE c.teacher_id = u.id) AS class_count
  FROM users u
  LEFT JOIN institutions i ON i.id = u.institution_id
  LEFT JOIN progress p ON p.user_id = u.id
`;

export function parseFutureSql(value) {
  if (!value) return false;
  const t = Date.parse(String(value).replace(' ', 'T') + (String(value).includes('Z') ? '' : 'Z'));
  return Number.isFinite(t) && t > Date.now();
}

export function mapAdminUser(row) {
  if (!row) return null;
  const role = normalizeRole(row.role);
  const solved = parseJsonObject(row.solved_json);
  const locked = parseFutureSql(row.locked_until);
  return {
    id: row.id, username: row.username, displayName: row.display_name || row.username,
    email: row.email || '', role, roleLabel: ROLE_LABELS[role] || role,
    status: row.status || 'active', institutionId: row.institution_id || null,
    institutionName: row.institution_name || '', institutionPlan: row.institution_plan || '',
    institutionStatus: row.institution_status || '',
    createdAt: row.created_at, updatedAt: row.updated_at || row.created_at,
    lastLoginAt: row.last_login_at || null, locked, lockedUntil: locked ? row.locked_until : null,
    failedLoginCount: locked ? 0 : Number(row.failed_login_count || 0),
    solvedCount: Object.keys(solved).length, xp: Number(row.xp || 0), streak: Number(row.streak || 0),
    lastActiveDay: row.last_active_day || null, submissionCount: Number(row.submission_count || 0),
    classCount: Number(row.class_count || 0)
  };
}

export async function getAdminUserById(env, id) {
  const row = await env.DB.prepare(`${ADMIN_USER_SELECT} WHERE u.id = ?`).bind(id).first();
  return row || null;
}

export async function assertTargetUserAccess(env, actor, targetId) {
  const target = await getAdminUserById(env, targetId);
  if (!target) return { error: bad('User not found.', 404) };
  if (actor.role !== 'superadmin') {
    if (target.role === 'superadmin' || target.role === 'org_admin') {
      return { error: bad('Only a super admin can manage administrator accounts.', 403) };
    }
    if (!actor.institutionId || target.institution_id !== actor.institutionId) {
      return { error: bad('You do not have access to this user.', 403) };
    }
  }
  return { target };
}

export { getInstitution, planLimits, cleanEmail, parseJsonArray };
