/* Authentication, sessions, RBAC, plans, rate limits and audit helpers. */

import {
  json, bad, uid, randomToken, sha256Hex, getCookie, sessionCookie, constantTimeEqual,
  cleanUsername, cleanEmail, cleanDisplayName, normalizeRole, slugify, getIp,
  hashPassword, verifyPassword, passwordPolicyError, passwordNeedsRehash, ROLES
} from './_utils.js';

export const SESSION_SECONDS = 60 * 60 * 24 * 30;
const MAX_SESSIONS_PER_USER = 10;

export const ROLE_LABELS = {
  superadmin: 'Super admin',
  org_admin: 'Organization admin',
  instructor: 'Teacher',
  student: 'Student'
};

export const PERMISSIONS = {
  superadmin: ['admin', 'manage_users', 'manage_institutions', 'manage_plans', 'manage_settings', 'view_audit', 'teacher', 'student'],
  org_admin: ['admin', 'manage_members', 'manage_invites', 'manage_assignments', 'manage_plans', 'view_audit', 'teacher', 'student'],
  instructor: ['teacher', 'manage_classes', 'manage_class_assignments', 'student'],
  student: ['student']
};

export const PLAN_LIMITS = {
  single_user: { maxClassesPerTeacher: 0, maxStudentsPerClass: 0, defaultSeats: 0, ssoRequiredAllowed: false },
  institution: { maxClassesPerTeacher: 10, maxStudentsPerClass: 150, defaultSeats: 100, ssoRequiredAllowed: false },
  enterprise: { maxClassesPerTeacher: null, maxStudentsPerClass: null, defaultSeats: null, ssoRequiredAllowed: true }
};

export function planLimits(plan) {
  return PLAN_LIMITS[plan] || PLAN_LIMITS.institution;
}

export function sqlDate(msFromNow = 0) {
  return new Date(Date.now() + msFromNow).toISOString().slice(0, 19).replace('T', ' ');
}

export function isSuper(user) { return !!user && user.role === 'superadmin'; }
export function isOrgAdmin(user) { return !!user && (user.role === 'org_admin' || user.role === 'superadmin'); }
export function isTeacher(user) { return !!user && ['superadmin', 'org_admin', 'instructor'].includes(user.role); }
export function isStudent(user) { return !!user && user.role === 'student'; }

export function publicUser(user) {
  if (!user) return null;
  const role = normalizeRole(user.role);
  const inst = user.institutionId ? {
    id: user.institutionId,
    name: user.institutionName || user.institution?.name || '',
    slug: user.institutionSlug || user.institution?.slug || '',
    plan: user.institutionPlan || user.institution?.plan || 'institution',
    status: user.institutionStatus || user.institution?.status || 'active',
    ssoRequired: !!(user.institutionSsoRequired ?? user.institution?.ssoRequired)
  } : null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName || user.display_name || user.username,
    email: user.email || null,
    role,
    roleLabel: ROLE_LABELS[role] || role,
    status: user.status || 'active',
    institution: inst,
    permissions: PERMISSIONS[role] || PERMISSIONS.student,
    createdAt: user.createdAt || user.created_at || null,
    lastLoginAt: user.lastLoginAt || user.last_login_at || null
  };
}

export async function getPublicUserById(env, id) {
  if (!env.DB || !id) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.email, u.role, u.status, u.created_at, u.last_login_at, u.institution_id,
            i.name AS institution_name, i.slug AS institution_slug, i.plan AS institution_plan,
            i.status AS institution_status, i.sso_required AS institution_sso_required
     FROM users u LEFT JOIN institutions i ON i.id = u.institution_id WHERE u.id = ?`
  ).bind(id).first();
  if (!row) return null;
  return publicUser({
    id: row.id, username: row.username, displayName: row.display_name, email: row.email,
    role: normalizeRole(row.role), status: row.status, institutionId: row.institution_id,
    institutionName: row.institution_name, institutionSlug: row.institution_slug,
    institutionPlan: row.institution_plan, institutionStatus: row.institution_status,
    institutionSsoRequired: !!row.institution_sso_required,
    createdAt: row.created_at, lastLoginAt: row.last_login_at
  });
}

function mapSessionRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email || '',
    role: normalizeRole(row.role),
    status: row.status || 'active',
    institutionId: row.institution_id || null,
    institutionName: row.institution_name || '',
    institutionSlug: row.institution_slug || '',
    institutionPlan: row.institution_plan || '',
    institutionStatus: row.institution_status || '',
    institutionSsoRequired: !!row.institution_sso_required,
    csrfToken: row.csrf_token || '',
    sessionId: row.session_id,
    sessionExpiresAt: row.expires_at,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at
  };
}

const SESSION_SELECT = `
  SELECT s.id AS session_id, s.csrf_token, s.expires_at,
         u.id, u.username, u.display_name, u.email, u.role, u.status, u.created_at, u.last_login_at,
         u.institution_id,
         i.name AS institution_name, i.slug AS institution_slug, i.plan AS institution_plan,
         i.status AS institution_status, i.sso_required AS institution_sso_required
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  LEFT JOIN institutions i ON i.id = u.institution_id
`;

export async function getSessionUser(env, request) {
  if (!env.DB) return null;
  const raw = getCookie(request, 'code2_session');
  if (!raw) return null;
  const id = await sha256Hex(raw);
  const row = await env.DB.prepare(`${SESSION_SELECT} WHERE s.id = ? AND s.expires_at > datetime('now')`).bind(id).first();
  if (!row) return null;
  const user = mapSessionRow(row);
  if (user.status !== 'active') return null;
  if (user.institutionStatus === 'suspended' && user.role !== 'superadmin') return null;
  return user;
}

/* Kept for older imports. */
export async function getUserFromSession(env, request) {
  return getSessionUser(env, request);
}

export function isSameOrigin(request) {
  let reqOrigin;
  try { reqOrigin = new URL(request.url).origin; } catch { return false; }
  const origin = request.headers.get('Origin');
  if (origin) return origin === reqOrigin;
  const referer = request.headers.get('Referer');
  if (!referer) return false;
  try { return new URL(referer).origin === reqOrigin; } catch { return false; }
}

export function checkCsrf(request, user) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  if (!isSameOrigin(request)) return false;
  const token = request.headers.get('X-CSRF-Token') || '';
  return !!token && !!user?.csrfToken && constantTimeEqual(token, user.csrfToken);
}

/**
 * Resolve the signed-in user and enforce CSRF on unsafe methods.
 * Returns { user } or { error: Response }.
 */
export async function requireUser(env, request, opts = {}) {
  const user = await getSessionUser(env, request);
  if (!user) return { error: bad('Authentication required.', 401) };
  if (!opts.skipCsrf && !checkCsrf(request, user)) {
    return { error: bad('Request blocked: invalid origin or CSRF token. Refresh the page and try again.', 403) };
  }
  if (opts.roles && !opts.roles.includes(user.role)) {
    return { error: bad('You do not have permission to perform this action.', 403) };
  }
  return { user };
}

export async function createSession(env, request, userId) {
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").bind().run().catch(() => {});
  const token = randomToken(32);
  const id = await sha256Hex(token);
  const csrfToken = randomToken(24);
  const expiresAt = sqlDate(SESSION_SECONDS * 1000);
  await env.DB.prepare(
    'INSERT INTO sessions (id, user_id, expires_at, csrf_token, ip, user_agent, last_seen_at) VALUES (?,?,?,?,?,?,datetime(\'now\'))'
  ).bind(id, userId, expiresAt, csrfToken, getIp(request), (request.headers.get('User-Agent') || '').slice(0, 240)).run();
  // Keep only the newest sessions per user.
  try {
    await env.DB.prepare(
      `DELETE FROM sessions WHERE user_id = ? AND id NOT IN (
         SELECT id FROM sessions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?
       )`
    ).bind(userId, userId, MAX_SESSIONS_PER_USER).run();
  } catch (_) { /* non-fatal */ }
  return { id, token, csrfToken, expiresAt, cookie: sessionCookie(token, SESSION_SECONDS) };
}

export async function revokeSessionByRequest(env, request) {
  if (!env.DB) return;
  const raw = getCookie(request, 'code2_session');
  if (!raw) return;
  const id = await sha256Hex(raw);
  await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
}

export function sessionResponseHeaders(cookie) {
  return { 'Set-Cookie': cookie };
}

export async function hashForStorage(password) {
  return hashPassword(password);
}

export async function loginRateLimit(env, request, identifier, limit = 12, windowSeconds = 600) {
  const key = `login:${getIp(request) || 'unknown'}:${String(identifier || '').slice(0, 80)}`;
  return rateLimit(env, key, limit, windowSeconds);
}

export async function registerRateLimit(env, request, limit = 8, windowSeconds = 3600) {
  return rateLimit(env, `register:${getIp(request) || 'unknown'}`, limit, windowSeconds);
}

export async function rateLimit(env, key, limit, windowSeconds) {
  if (!env.DB) return { allowed: true };
  const now = Math.floor(Date.now() / 1000);
  try {
    const row = await env.DB.prepare('SELECT window_start, count FROM rate_limits WHERE key = ?').bind(key).first();
    if (!row || now - Number(row.window_start) >= windowSeconds) {
      await env.DB.prepare(
        'INSERT INTO rate_limits (key, window_start, count) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET window_start=excluded.window_start, count=1'
      ).bind(key, now).run();
      return { allowed: true, remaining: limit - 1 };
    }
    if (Number(row.count) >= limit) {
      return { allowed: false, retryAfter: Math.max(1, windowSeconds - (now - Number(row.window_start))) };
    }
    await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
    return { allowed: true, remaining: Math.max(0, limit - Number(row.count) - 1) };
  } catch (_) {
    return { allowed: true };
  }
}

export async function verifyTurnstile(env, request, token) {
  if (!env.TURNSTILE_SECRET_KEY) return { ok: true, skipped: true };
  if (!token) return { ok: false, error: 'Please complete the human verification challenge.' };
  try {
    const form = new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: String(token).slice(0, 2048),
      remoteip: getIp(request) || ''
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    if (!data.success) return { ok: false, error: 'Human verification failed. Please try again.' };
    return { ok: true };
  } catch (_) {
    return { ok: false, error: 'Human verification is temporarily unavailable. Try again shortly.' };
  }
}

/* ---------------- settings ---------------- */

const DEFAULT_SETTINGS = {
  signup_enabled: 'true',
  signup_require_invite: 'false',
  leaderboard_public: 'true',
  allow_domain_autojoin: 'true'
};

export async function getSettings(env) {
  const out = { ...DEFAULT_SETTINGS };
  if (!env.DB) return out;
  try {
    const rows = await env.DB.prepare('SELECT key, value FROM settings').all();
    for (const r of rows.results || []) {
      if (r.key in out) out[r.key] = String(r.value);
    }
  } catch (_) { /* table may not exist before migration */ }
  return out;
}

export async function setSetting(env, key, value, userId) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_by, updated_at) VALUES (?,?,?,datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=datetime('now')`
  ).bind(key, String(value), userId || null).run();
}

export function truthy(v) {
  return v === true || v === 'true' || v === 1 || v === '1';
}

/* ---------------- audit ---------------- */

export async function audit(env, request, actor, action, opts = {}) {
  if (!env.DB) return;
  try {
    const details = JSON.stringify(opts.details || {}).slice(0, 4000);
    await env.DB.prepare(
      `INSERT INTO audit_logs
       (id, actor_user_id, actor_username, actor_role, institution_id, action, target_type, target_id, details_json, ip, user_agent)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(
      uid(), actor?.id || null, actor?.username || null, actor?.role || null,
      opts.institutionId ?? actor?.institutionId ?? null,
      String(action || 'unknown').slice(0, 80), opts.targetType || null, opts.targetId ? String(opts.targetId).slice(0, 120) : null,
      details, getIp(request), (request.headers.get('User-Agent') || '').slice(0, 220)
    ).run();
  } catch (_) { /* auditing must never break the main action */ }
}

/* ---------------- institutions & plans ---------------- */

export async function getInstitution(env, id) {
  if (!id) return null;
  return env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(id).first();
}

export async function countInstitutionMembers(env, institutionId) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE institution_id = ?').bind(institutionId).first();
  return Number(row?.n || 0);
}

export async function checkSeatAvailable(env, institution) {
  if (!institution) return { ok: false, error: 'Institution not found.' };
  if (institution.status !== 'active') return { ok: false, error: 'This institution is suspended.' };
  if (institution.seat_limit === null || institution.seat_limit === undefined) return { ok: true };
  const used = await countInstitutionMembers(env, institution.id);
  if (used >= Number(institution.seat_limit)) {
    return { ok: false, error: 'This institution has reached its seat limit. Ask an administrator to add seats.' };
  }
  return { ok: true, used, limit: Number(institution.seat_limit) };
}

export async function findInstitutionByEmailDomain(env, email) {
  const domain = String(email || '').toLowerCase().split('@')[1] || '';
  if (!domain) return null;
  const row = await env.DB.prepare(
    `SELECT i.* FROM institution_domains d
     JOIN institutions i ON i.id = d.institution_id
     WHERE d.domain = ? AND i.status = 'active' AND i.allow_domain_join = 1
     LIMIT 1`
  ).bind(domain).first();
  return row || null;
}

export async function emailInInstitutionDomain(env, institutionId, email) {
  const domain = String(email || '').toLowerCase().split('@')[1] || '';
  if (!domain || !institutionId) return false;
  const row = await env.DB.prepare('SELECT domain FROM institution_domains WHERE institution_id = ? AND domain = ?').bind(institutionId, domain).first();
  return !!row;
}

export async function joinInstitution(env, user, institution, role = 'student') {
  const seat = await checkSeatAvailable(env, institution);
  if (!seat.ok) return seat;
  const cleanRole = role === 'instructor' || role === 'org_admin' ? role : 'student';
  await env.DB.prepare("UPDATE users SET institution_id = ?, role = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(institution.id, cleanRole, user.id).run();
  return { ok: true };
}

export function availablePlans() {
  return [
    {
      id: 'free', name: 'Free', price: '₹0 / $0', period: 'forever · account required',
      tagline: 'Compiler, problems, lessons and verified test submissions for every registered learner',
      features: ['Browser compiler for all 8 languages', '200 practice problems and 120 lessons', 'Server-verified test submissions with per-test results', 'Account progress sync, achievements and credentials', 'Daily challenge and weekly practice contests']
    },
    {
      id: 'single_user', name: 'Single User', price: '₹200 / $3', period: 'per month',
      tagline: 'For individual learners',
      features: ['Everything in Free', 'Student panel and join classes with a teacher code', 'Verified submission history across devices', 'Certificates and awards linked to your account']
    },
    {
      id: 'institution_100', name: 'Institution — 100 students', price: '₹150 / $2', period: 'per student / month',
      tagline: 'For classrooms and coding cohorts',
      features: ['Everything in Single User', 'Organization admin panel and member management', 'Teacher panel: classes, rosters, join codes and assignments', 'Batches, medals, honours, awards and issued certificates', 'Plan limits: 10 classes per teacher, 150 students per class, default 100 seats']
    },
    {
      id: 'institution_300', name: 'Institution — 300 members', price: '₹50 / $1', period: 'per student / month',
      tagline: 'For larger educational institutions',
      features: ['Everything in Institution 100', 'Default 300 seats', 'Organization-wide reporting and audit history']
    },
    {
      id: 'enterprise', name: 'Enterprise', price: 'Contact us', period: 'annual agreement',
      tagline: 'For academies and large organizations',
      features: ['Everything in Institution', 'Enterprise single sign-on when enabled', 'Domain auto-join and optional SSO-only enforcement', 'Unlimited classes, students and configurable seats', 'Full audit log, organization-wide analytics and dedicated onboarding']
    }
  ];
}

export function planRequestLimits() {
  return { institution: 1, enterprise: 1 };
}

export async function cleanupSsoStates(env) {
  try { await env.DB.prepare("DELETE FROM sso_states WHERE expires_at <= datetime('now')").run(); } catch (_) {}
}

export { ROLES, cleanUsername, cleanEmail, cleanDisplayName, normalizeRole, slugify, passwordPolicyError, verifyPassword, hashPassword, passwordNeedsRehash, uid, randomToken, sha256Hex };
