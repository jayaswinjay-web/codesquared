import { json, bad, readJson } from '../../_utils.js';
import { requireUser, audit } from '../../_auth.js';
import {
  parseProblemIds, cleanDueDate, parseJsonArray, getClassOrError, getProgressForUsers, assignmentSummary
} from '../../_org.js';

async function loadAssignmentForStaff(env, request, user, id) {
  const row = await env.DB.prepare(
    `SELECT a.*, c.name AS class_name FROM assignments a LEFT JOIN classes c ON c.id = a.class_id WHERE a.id = ?`
  ).bind(id).first();
  if (!row) return { error: bad('Assignment not found.', 404) };
  if (row.class_id) {
    const access = await getClassOrError(env, request, user, row.class_id);
    if (access.error) return access;
    return { row, institution: access.institution };
  }
  if (user.role === 'instructor') return { error: bad('Teachers can only manage assignments for their classes.', 403) };
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin'] });
  if (auth.error) return auth;
  if (!auth.user.institutionId && auth.user.role !== 'superadmin') return { error: bad('No institution assigned.', 400) };
  if (auth.user.role === 'org_admin' && row.institution_id !== auth.user.institutionId) return { error: bad('You do not have access to this assignment.', 403) };
  return { row, institution: null };
}

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const loaded = await loadAssignmentForStaff(env, request, auth.user, params.id);
  if (loaded.error) return loaded.error;
  const row = loaded.row;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  const title = body.title !== undefined ? String(body.title || '').replace(/\s+/g, ' ').trim().slice(0, 120) : row.title;
  const description = body.description !== undefined ? String(body.description || '').trim().slice(0, 1000) : (row.description || '');
  let problemIds = parseJsonArray(row.problem_ids_json);
  if (body.problemIds !== undefined) {
    const parsed = parseProblemIds(body.problemIds);
    if (!parsed || parsed.length === 0) return bad('Select at least one valid problem ID.');
    problemIds = parsed;
  }
  let dueValue = row.due_date || null;
  if (body.dueDate !== undefined) {
    const due = cleanDueDate(body.dueDate);
    if (due.error) return bad(due.error);
    dueValue = due.value;
  }
  if (title.length < 3) return bad('Assignment title must be at least 3 characters.');
  await env.DB.prepare(
    "UPDATE assignments SET title = ?, description = ?, problem_ids_json = ?, due_date = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(title, description, JSON.stringify(problemIds), dueValue, params.id).run();
  await audit(env, request, auth.user, 'assignment.updated', {
    institutionId: row.institution_id, targetType: 'assignment', targetId: params.id,
    details: { title, problems: problemIds.length, dueDate: dueValue }
  });
  return json({ ok: true, assignment: { id: params.id, title, description, problemIds, dueDate: dueValue } });
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const loaded = await loadAssignmentForStaff(env, request, auth.user, params.id);
  if (loaded.error) return loaded.error;
  await env.DB.prepare('DELETE FROM assignments WHERE id = ?').bind(params.id).run();
  await audit(env, request, auth.user, 'assignment.deleted', {
    institutionId: loaded.row.institution_id, targetType: 'assignment', targetId: params.id,
    details: { title: loaded.row.title, classId: loaded.row.class_id || null }
  });
  return json({ ok: true });
}

export async function onRequestPost({ request, env, params }) {
  // Return a stats summary for this assignment (used by teacher panel refresh).
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const loaded = await loadAssignmentForStaff(env, request, auth.user, params.id);
  if (loaded.error) return loaded.error;
  const row = loaded.row;
  let memberIds;
  if (row.class_id) {
    const rows = await env.DB.prepare("SELECT user_id FROM class_members WHERE class_id = ? AND role = 'student'").bind(row.class_id).all();
    memberIds = (rows.results || []).map((r) => r.user_id);
  } else {
    const rows = await env.DB.prepare("SELECT id FROM users WHERE institution_id = ? AND role = 'student' AND status = 'active'").bind(row.institution_id).all();
    memberIds = (rows.results || []).map((r) => r.id);
  }
  const progressMap = await getProgressForUsers(env, memberIds);
  const summary = assignmentSummary(row, parseJsonArray(row.problem_ids_json), memberIds, progressMap);
  return json({ ok: true, assignment: summary });
}
