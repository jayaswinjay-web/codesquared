import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';
import {
  requireStaffContext, parseProblemIds, cleanDueDate, parseJsonArray, parseJsonObject,
  getProgressForUsers, assignmentSummary, classStudentIds, institutionMemberIds, getClassOrError
} from '../_org.js';

function isStaffRole(role) { return ['superadmin', 'org_admin', 'instructor'].includes(role); }

function mapStudentAssignment(a, solvedObj) {
  const problemIds = parseJsonArray(a.problem_ids_json);
  const solvedCount = problemIds.filter((pid) => Object.prototype.hasOwnProperty.call(solvedObj, pid)).length;
  return {
    id: a.id, institutionId: a.institution_id, classId: a.class_id || null, className: a.class_name || null,
    title: a.title, description: a.description || '', problemIds, dueDate: a.due_date || null,
    createdAt: a.created_at, solvedCount, totalProblems: problemIds.length,
    completed: problemIds.length > 0 && solvedCount === problemIds.length
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;

  if (!isStaffRole(user.role)) {
    if (!user.institutionId) return json({ ok: true, assignments: [], scope: 'student' });
    const progressRow = await env.DB.prepare('SELECT solved_json FROM progress WHERE user_id = ?').bind(user.id).first();
    const solved = parseJsonObject(progressRow?.solved_json);
    const rows = await env.DB.prepare(
      `SELECT a.*, c.name AS class_name
       FROM assignments a LEFT JOIN classes c ON c.id = a.class_id
       WHERE a.institution_id = ? AND (
         a.class_id IS NULL OR EXISTS (
           SELECT 1 FROM class_members cm WHERE cm.class_id = a.class_id AND cm.user_id = ? AND cm.role = 'student'
         )
       ) ORDER BY COALESCE(a.due_date, '9999-12-31') ASC, a.created_at DESC LIMIT 200`
    ).bind(user.institutionId, user.id).all();
    return json({ ok: true, scope: 'student', assignments: (rows.results || []).map((a) => mapStudentAssignment(a, solved)) });
  }

  const ctx = await requireStaffContext(env, request, user);
  if (ctx.error) return ctx.error;
  const url = new URL(request.url);
  const classId = url.searchParams.get('classId') || '';
  const rows = classId
    ? await env.DB.prepare(
        `SELECT a.*, c.name AS class_name FROM assignments a LEFT JOIN classes c ON c.id = a.class_id
         WHERE a.institution_id = ? AND a.class_id = ? ORDER BY a.created_at DESC LIMIT 200`
      ).bind(ctx.institution.id, classId).all()
    : await env.DB.prepare(
        `SELECT a.*, c.name AS class_name FROM assignments a LEFT JOIN classes c ON c.id = a.class_id
         WHERE a.institution_id = ? ORDER BY a.created_at DESC LIMIT 200`
      ).bind(ctx.institution.id).all();

  const assignments = rows.results || [];
  const out = [];
  for (const a of assignments) {
    const problemIds = parseJsonArray(a.problem_ids_json);
    const memberIds = a.class_id ? await classStudentIds(env, a.class_id) : await institutionMemberIds(env, a.institution_id);
    const progressMap = await getProgressForUsers(env, memberIds);
    const summary = assignmentSummary(a, problemIds, memberIds, progressMap);
    summary.problemIds = problemIds;
    out.push(summary);
  }
  return json({ ok: true, scope: 'staff', assignments: out });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const title = String(body.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const description = String(body.description || '').trim().slice(0, 1000);
  const problemIds = parseProblemIds(body.problemIds);
  const due = cleanDueDate(body.dueDate);
  const classId = body.classId ? String(body.classId).trim() : '';
  if (title.length < 3) return bad('Assignment title must be at least 3 characters.');
  if (!problemIds || problemIds.length === 0) return bad('Select at least one valid problem ID (for example p001) — up to 50 problems.');
  if (due.error) return bad(due.error);

  let cls = null;
  let institutionId;
  if (classId) {
    const access = await getClassOrError(env, request, user, classId);
    if (access.error) return access.error;
    cls = access.cls;
    const csrfCtx = await requireStaffContext(env, request, user);
    if (csrfCtx.error) return csrfCtx.error;
    if (cls.institution_id !== csrfCtx.institution.id) return bad('Class is outside your institution.', 403);
    institutionId = csrfCtx.institution.id;
  } else {
    if (user.role === 'instructor') return bad('Teachers must assign work to one of their classes.');
    const ctx = await requireStaffContext(env, request, user);
    if (ctx.error) return ctx.error;
    institutionId = ctx.institution.id;
  }

  const id = uid();
  await env.DB.prepare(
    'INSERT INTO assignments (id, institution_id, class_id, title, description, problem_ids_json, due_date, created_by) VALUES (?,?,?,?,?,?,?,?)'
  ).bind(id, institutionId, cls ? cls.id : null, title, description, JSON.stringify(problemIds), due.value, user.id).run();
  await audit(env, request, user, 'assignment.created', {
    institutionId, targetType: 'assignment', targetId: id, details: { title, classId: cls?.id || null, problems: problemIds.length, dueDate: due.value }
  });
  return json({
    ok: true,
    assignment: {
      id, institutionId, classId: cls?.id || null, className: cls?.name || null,
      title, description, problemIds, dueDate: due.value, createdAt: new Date().toISOString()
    }
  }, 201);
}
