import { json, bad, readJson, normalizeRole } from '../../_utils.js';
import { requireUser, audit, checkSeatAvailable } from '../../_auth.js';
import {
  getClassOrError, uniqueJoinCode, parseJsonArray, getProgressForUsers, assignmentSummary
} from '../../_org.js';

async function classDetail(env, request, user, classId) {
  const access = await getClassOrError(env, request, user, classId);
  if (access.error) return access;
  const cls = access.cls;
  const studentRows = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.email, u.role, u.status, u.created_at, u.last_login_at,
            cm.joined_at, p.solved_json, p.xp, p.streak, p.last_active_day
     FROM class_members cm JOIN users u ON u.id = cm.user_id
     LEFT JOIN progress p ON p.user_id = u.id
     WHERE cm.class_id = ? AND cm.role = 'student' ORDER BY u.display_name ASC, u.username ASC LIMIT 500`
  ).bind(classId).all();
  const students = (studentRows.results || []).map((r) => {
    let solved = {};
    try { solved = JSON.parse(r.solved_json || '{}') || {}; } catch (_) {}
    return {
      id: r.id, username: r.username, displayName: r.display_name, email: r.email || '',
      role: normalizeRole(r.role), status: r.status, joinedAt: r.joined_at, lastLoginAt: r.last_login_at,
      solvedCount: Object.keys(solved).length, xp: Number(r.xp || 0), streak: Number(r.streak || 0),
      lastActiveDay: r.last_active_day || null
    };
  });
  const studentIds = students.map((s) => s.id);
  const progressMap = await getProgressForUsers(env, studentIds);
  const assignmentRows = await env.DB.prepare(
    'SELECT * FROM assignments WHERE class_id = ? ORDER BY created_at DESC LIMIT 100'
  ).bind(classId).all();
  const assignments = (assignmentRows.results || []).map((a) => {
    const problemIds = parseJsonArray(a.problem_ids_json);
    const summary = assignmentSummary(a, problemIds, studentIds, progressMap);
    return { ...summary, problemIds };
  });

  return {
    ok: true,
    plan: access.institution.plan,
    limits: access.limits,
    class: {
      id: cls.id, institutionId: cls.institution_id, name: cls.name, subject: cls.subject || '',
      description: cls.description || '', teacherId: cls.teacher_id,
      teacherName: cls.teacher_name || cls.teacher_username || '', joinCode: cls.join_code,
      status: cls.status, createdAt: cls.created_at, updatedAt: cls.updated_at
    },
    students,
    assignments
  };
}

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const detail = await classDetail(env, request, auth.user, params.id);
  if (detail.error) return detail.error;
  return json(detail);
}

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const access = await getClassOrError(env, request, auth.user, params.id);
  if (access.error) return access.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const cls = access.cls;
  const name = body.name !== undefined ? String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 80) : cls.name;
  const subject = body.subject !== undefined ? String(body.subject || '').trim().slice(0, 60) : (cls.subject || '');
  const description = body.description !== undefined ? String(body.description || '').trim().slice(0, 400) : (cls.description || '');
  if (name.length < 2) return bad('Class name must be at least 2 characters.');
  const status = body.status === 'archived' ? 'archived' : (body.status === 'active' ? 'active' : cls.status);
  await env.DB.prepare("UPDATE classes SET name = ?, subject = ?, description = ?, status = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(name, subject, description, status, params.id).run();
  await audit(env, request, auth.user, 'class.updated', { institutionId: cls.institution_id, targetType: 'class', targetId: params.id, details: { name, status } });
  return json({ ok: true });
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const access = await getClassOrError(env, request, auth.user, params.id);
  if (access.error) return access.error;
  await env.DB.prepare('DELETE FROM classes WHERE id = ?').bind(params.id).run();
  await audit(env, request, auth.user, 'class.deleted', { institutionId: access.cls.institution_id, targetType: 'class', targetId: params.id, details: { name: access.cls.name } });
  return json({ ok: true });
}

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const access = await getClassOrError(env, request, auth.user, params.id);
  if (access.error) return access.error;
  const cls = access.cls;
  const body = await readJson(request);
  const action = String(body?.action || '');

  if (action === 'add_member') {
    const identifier = String(body.identifier || '').trim().toLowerCase().slice(0, 120);
    if (!identifier) return bad('Enter a student username or email.');
    const target = identifier.includes('@')
      ? await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(identifier).first()
      : await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(identifier.replace(/[^a-z0-9_]/g, '')).first();
    if (!target) return bad('No account was found with that username or email.', 404);
    if (target.status !== 'active') return bad('That account is disabled.');
    if (normalizeRole(target.role) !== 'student') return bad('Only student accounts can be added to a class roster.');
    if (target.institution_id && target.institution_id !== cls.institution_id) {
      return bad('That student belongs to another institution.', 409);
    }
    const existing = await env.DB.prepare('SELECT 1 AS ok FROM class_members WHERE class_id = ? AND user_id = ?').bind(cls.id, target.id).first();
    if (existing) return bad('That student is already in this class.', 409);
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM class_members WHERE class_id = ? AND role = 'student'").bind(cls.id).first();
    const maxStudents = access.limits.maxStudentsPerClass;
    if (maxStudents !== null && maxStudents !== undefined && Number(countRow?.n || 0) >= maxStudents) {
      return bad(`This class has reached its plan limit of ${maxStudents} students. Upgrade to Enterprise for unlimited class size.`, 403, { code: 'plan_limit' });
    }
    if (!target.institution_id) {
      const seat = await checkSeatAvailable(env, access.institution);
      if (!seat.ok) return bad(seat.error, 409);
      await env.DB.prepare("UPDATE users SET institution_id = ?, role = 'student', updated_at = datetime('now') WHERE id = ?")
        .bind(cls.institution_id, target.id).run();
      await audit(env, request, auth.user, 'institution.member_joined', {
        institutionId: cls.institution_id, targetType: 'user', targetId: target.id, details: { via: 'class_roster', classId: cls.id }
      });
    }
    await env.DB.prepare("INSERT INTO class_members (class_id, user_id, role) VALUES (?, ?, 'student')").bind(cls.id, target.id).run();
    await audit(env, request, auth.user, 'class.member_added', {
      institutionId: cls.institution_id, targetType: 'user', targetId: target.id, details: { classId: cls.id, username: target.username }
    });
    return json({
      ok: true,
      student: {
        id: target.id, username: target.username, displayName: target.display_name, email: target.email || '',
        role: 'student', status: target.status, solvedCount: 0, xp: 0, streak: 0, lastActiveDay: null
      }
    }, 201);
  }

  if (action === 'remove_member') {
    const userId = String(body.userId || '').trim();
    if (!userId) return bad('userId is required.');
    const res = await env.DB.prepare("DELETE FROM class_members WHERE class_id = ? AND user_id = ? AND role = 'student'").bind(cls.id, userId).run();
    if (!res.meta?.changes) return bad('Student was not found in this class.', 404);
    await audit(env, request, auth.user, 'class.member_removed', {
      institutionId: cls.institution_id, targetType: 'user', targetId: userId, details: { classId: cls.id }
    });
    return json({ ok: true });
  }

  if (action === 'regenerate_code') {
    const joinCode = await uniqueJoinCode(env);
    await env.DB.prepare("UPDATE classes SET join_code = ?, updated_at = datetime('now') WHERE id = ?").bind(joinCode, cls.id).run();
    await audit(env, request, auth.user, 'class.join_code_regenerated', {
      institutionId: cls.institution_id, targetType: 'class', targetId: cls.id
    });
    return json({ ok: true, joinCode });
  }

  return bad('Unsupported class action.');
}
