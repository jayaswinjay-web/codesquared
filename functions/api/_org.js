/* Shared helpers for institutions, classes, assignments and rosters. */

import { bad, uid } from './_utils.js';
import {
  getInstitution, planLimits, isSuper, isOrgAdmin, isTeacher, normalizeRole, checkSeatAvailable
} from './_auth.js';

export const STAFF_ROLES = ['superadmin', 'org_admin', 'instructor'];
export const ADMIN_ROLES = ['superadmin', 'org_admin'];

export function parseJsonArray(s) {
  try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export function parseJsonObject(s) {
  try { const v = JSON.parse(s || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

export function parseProblemIds(input) {
  let arr = [];
  if (Array.isArray(input)) arr = input;
  else if (typeof input === 'string') arr = input.split(/[\s,;]+/);
  const out = [];
  for (const raw of arr) {
    const id = String(raw || '').trim();
    if (!id) continue;
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id)) return null;
    if (!out.includes(id)) out.push(id);
    if (out.length > 50) return null;
  }
  return out;
}

export function cleanDueDate(input) {
  const s = String(input || '').trim();
  if (!s) return { value: null };
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.test(s)) return { error: 'Due date must be YYYY-MM-DD or an ISO date-time.' };
  const t = Date.parse(s.includes('T') || s.includes(' ') ? s.replace(' ', 'T') + (s.length <= 10 ? 'T23:59:59Z' : 'Z') : s);
  if (!Number.isFinite(t)) return { error: 'Due date is not a valid date.' };
  return { value: s };
}

export function staffInstitution(env, user, request) {
  const url = new URL(request.url);
  const instId = isSuper(user) ? (url.searchParams.get('institutionId') || user.institutionId) : user.institutionId;
  if (!instId) return { error: bad('Select an institution first (institutionId is required for platform administrators).', 400) };
  return { institutionId: instId };
}

/**
 * Resolve the institution for a staff request.
 * Returns { user, institution, limits, institutionId } or { error }.
 */
export async function requireStaffContext(env, request, user, opts = {}) {
  const roles = opts.roles || STAFF_ROLES;
  if (!roles.includes(user.role)) return { error: bad('Staff access required.', 403) };
  const resolved = staffInstitution(env, user, request);
  if (resolved.error) return resolved;
  const institution = await getInstitution(env, resolved.institutionId);
  if (!institution) return { error: bad('Institution not found.', 404) };
  if (!isSuper(user) && user.institutionId !== institution.id) return { error: bad('You do not have access to this institution.', 403) };
  if (institution.status !== 'active' && !isSuper(user)) return { error: bad('This institution is suspended.', 403) };
  const limits = planLimits(institution.plan);
  if (opts.requirePlan && limits.maxClassesPerTeacher === 0) {
    return { error: bad('Teacher tools require an Institution or Enterprise plan. Ask a platform administrator to activate an institution plan.', 402) };
  }
  return { user, institution, institutionId: institution.id, limits, plan: institution.plan, isSuper: isSuper(user), isOrgAdmin: isOrgAdmin(user) };
}

export async function uniqueJoinCode(env) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = new Uint8Array(7);
    crypto.getRandomValues(bytes);
    for (const b of bytes) code += chars[b % chars.length];
    const exists = await env.DB.prepare('SELECT id FROM classes WHERE join_code = ?').bind(code).first();
    if (!exists) return code;
  }
  return ('C' + Date.now().toString(36).toUpperCase() + 'X').slice(0, 8);
}

export async function getClassAccess(env, user, classId) {
  const cls = await env.DB.prepare(
    `SELECT c.*, u.username AS teacher_username, u.display_name AS teacher_name
     FROM classes c JOIN users u ON u.id = c.teacher_id WHERE c.id = ?`
  ).bind(classId).first();
  if (!cls) return { error: bad('Class not found.', 404) };
  const institution = await getInstitution(env, cls.institution_id);
  if (!institution) return { error: bad('Institution not found.', 404) };
  if (!isSuper(user)) {
    if (institution.status !== 'active') return { error: bad('This institution is suspended.', 403) };
    if (isOrgAdmin(user)) {
      if (user.institutionId !== institution.id) return { error: bad('You do not have access to this class.', 403) };
    } else if (user.role === 'instructor') {
      if (user.institutionId !== institution.id) return { error: bad('You do not have access to this class.', 403) };
      if (cls.teacher_id !== user.id) {
        const co = await env.DB.prepare("SELECT 1 AS ok FROM class_members WHERE class_id = ? AND user_id = ? AND role = 'teacher'").bind(cls.id, user.id).first();
        if (!co) return { error: bad('You do not teach this class.', 403) };
      }
    } else {
      return { error: bad('Staff access required.', 403) };
    }
  }
  const limits = planLimits(institution.plan);
  if (limits.maxClassesPerTeacher === 0) {
    return { error: bad('Teacher tools require an Institution or Enterprise plan.', 402) };
  }
  return { cls, institution, limits };
}

export async function listAccessibleClasses(env, user, institution) {
  const base = `SELECT c.*, u.username AS teacher_username, u.display_name AS teacher_name,
      (SELECT COUNT(*) FROM class_members cm WHERE cm.class_id = c.id AND cm.role = 'student') AS student_count,
      (SELECT COUNT(*) FROM assignments a WHERE a.class_id = c.id) AS assignment_count
    FROM classes c JOIN users u ON u.id = c.teacher_id`;
  let rows;
  if (isOrgAdmin(user) || isSuper(user)) {
    rows = await env.DB.prepare(`${base} WHERE c.institution_id = ? ORDER BY c.created_at DESC`).bind(institution.id).all();
  } else {
    rows = await env.DB.prepare(
      `${base} WHERE c.institution_id = ? AND (c.teacher_id = ? OR EXISTS (
         SELECT 1 FROM class_members cm2 WHERE cm2.class_id = c.id AND cm2.user_id = ? AND cm2.role = 'teacher'
       )) ORDER BY c.created_at DESC`
    ).bind(institution.id, user.id, user.id).all();
  }
  return (rows.results || []).map((c) => ({
    id: c.id, institutionId: c.institution_id, name: c.name, subject: c.subject || '', description: c.description || '',
    teacherId: c.teacher_id, teacherName: c.teacher_name || c.teacher_username || '',
    joinCode: c.join_code, status: c.status, studentCount: Number(c.student_count || 0),
    assignmentCount: Number(c.assignment_count || 0), createdAt: c.created_at, updatedAt: c.updated_at
  }));
}

export async function listInstitutionMembers(env, institutionId) {
  const rows = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.email, u.role, u.status, u.created_at, u.last_login_at,
            p.solved_json, p.xp, p.streak, p.last_active_day, p.updated_at AS progress_updated_at,
            (SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id) AS submission_count
     FROM users u LEFT JOIN progress p ON p.user_id = u.id
     WHERE u.institution_id = ? ORDER BY u.created_at ASC LIMIT 1000`
  ).bind(institutionId).all();
  return (rows.results || []).map((r) => {
    const solved = parseJsonObject(r.solved_json);
    return {
      id: r.id, username: r.username, displayName: r.display_name, email: r.email || '',
      role: normalizeRole(r.role), roleLabel: r.role, status: r.status || 'active',
      createdAt: r.created_at, lastLoginAt: r.last_login_at || null,
      solvedCount: Object.keys(solved).length, xp: Number(r.xp || 0), streak: Number(r.streak || 0),
      lastActiveDay: r.last_active_day || null, submissionCount: Number(r.submission_count || 0)
    };
  });
}

export async function getProgressForUsers(env, userIds) {
  const map = new Map();
  const ids = [...new Set(userIds)].slice(0, 1000);
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const placeholders = chunk.map(() => '?').join(',');
    const rows = await env.DB.prepare(
      `SELECT user_id, solved_json, xp, streak, last_active_day FROM progress WHERE user_id IN (${placeholders})`
    ).bind(...chunk).all();
    for (const r of rows.results || []) {
      map.set(r.user_id, { solved: parseJsonObject(r.solved_json), xp: Number(r.xp || 0), streak: Number(r.streak || 0), lastActiveDay: r.last_active_day || null });
    }
  }
  return map;
}

export function assignmentSummary(a, problemIds, memberIds, progressMap) {
  const perStudent = {};
  let completedStudents = 0;
  let totalSolved = 0;
  for (const id of memberIds) {
    const p = progressMap.get(id);
    const solved = problemIds.filter((pid) => p && Object.prototype.hasOwnProperty.call(p.solved, pid)).length;
    const complete = problemIds.length > 0 && solved === problemIds.length;
    if (complete) completedStudents++;
    totalSolved += solved;
    if (memberIds.length <= 300) perStudent[id] = { solved, complete };
  }
  const totalStudents = memberIds.length;
  return {
    id: a.id, institutionId: a.institution_id, classId: a.class_id || null, className: a.class_name || null,
    title: a.title, description: a.description || '', problemIds, dueDate: a.due_date || null,
    createdBy: a.created_by || null, createdAt: a.created_at, updatedAt: a.updated_at,
    stats: {
      totalStudents, completedStudents,
      completionRate: totalStudents ? Math.round((completedStudents / totalStudents) * 100) : 0,
      averageSolved: totalStudents ? Math.round((totalSolved / totalStudents) * 10) / 10 : 0,
      totalProblems: problemIds.length
    },
    perStudent
  };
}

export async function classStudentIds(env, classId) {
  const rows = await env.DB.prepare("SELECT user_id FROM class_members WHERE class_id = ? AND role = 'student'").bind(classId).all();
  return (rows.results || []).map((r) => r.user_id);
}

export async function institutionMemberIds(env, institutionId) {
  const rows = await env.DB.prepare("SELECT id FROM users WHERE institution_id = ? AND role = 'student' AND status = 'active'").bind(institutionId).all();
  return (rows.results || []).map((r) => r.id);
}

export async function getClassOrError(env, request, user, classId) {
  const access = await getClassAccess(env, user, classId);
  if (access.error) return access;
  if (!isSuper(user)) {
    const resolved = staffInstitution(env, user, request);
    if (resolved.error) return resolved;
    if (resolved.institutionId !== access.cls.institution_id) return { error: bad('You do not have access to this class.', 403) };
  }
  return access;
}

export { checkSeatAvailable, uid };
