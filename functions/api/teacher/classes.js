import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';
import { requireStaffContext, uniqueJoinCode, listAccessibleClasses } from '../_org.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const ctx = await requireStaffContext(env, request, auth.user, { requirePlan: true });
  if (ctx.error) return ctx.error;
  const classes = await listAccessibleClasses(env, auth.user, ctx.institution);
  return json({
    ok: true,
    classes,
    plan: ctx.plan,
    limits: ctx.limits,
    institution: { id: ctx.institution.id, name: ctx.institution.name }
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request, { roles: ['superadmin', 'org_admin', 'instructor'] });
  if (auth.error) return auth.error;
  const user = auth.user;
  const ctx = await requireStaffContext(env, request, user, { requirePlan: true });
  if (ctx.error) return ctx.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const subject = String(body.subject || '').trim().slice(0, 60);
  const description = String(body.description || '').trim().slice(0, 400);
  if (name.length < 2) return bad('Class name must be at least 2 characters.');

  const limit = ctx.limits.maxClassesPerTeacher;
  if (limit !== null && limit !== undefined && user.role !== 'superadmin') {
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM classes WHERE teacher_id = ? AND status = 'active'").bind(user.id).first();
    if (Number(countRow?.n || 0) >= limit) {
      return bad(`Your plan allows up to ${limit} active classes per teacher. Upgrade to Enterprise for unlimited classes.`, 403, { code: 'plan_limit' });
    }
  }

  const id = uid();
  const joinCode = await uniqueJoinCode(env);
  await env.DB.prepare(
    "INSERT INTO classes (id, institution_id, name, subject, description, teacher_id, join_code, status) VALUES (?,?,?,?,?,?,?, 'active')"
  ).bind(id, ctx.institution.id, name, subject, description, user.id, joinCode).run();
  await audit(env, request, user, 'class.created', {
    institutionId: ctx.institution.id, targetType: 'class', targetId: id, details: { name, subject }
  });
  return json({
    ok: true,
    class: {
      id, institutionId: ctx.institution.id, name, subject, description, teacherId: user.id,
      teacherName: user.displayName || user.username, joinCode, status: 'active', studentCount: 0, assignmentCount: 0
    }
  }, 201);
}
