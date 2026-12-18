import { json, bad } from '../_utils.js';
import { requireUser } from '../_auth.js';
import { requireStaffContext, listAccessibleClasses } from '../_org.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const ctx = await requireStaffContext(env, request, auth.user, { requirePlan: true });
  if (ctx.error) return ctx.error;
  const classes = await listAccessibleClasses(env, auth.user, ctx.institution);
  const students = classes.reduce((n, c) => n + c.studentCount, 0);
  const assignments = classes.reduce((n, c) => n + c.assignmentCount, 0);
  const active = classes.filter((c) => c.status === 'active').length;
  return json({
    ok: true,
    plan: ctx.plan,
    limits: ctx.limits,
    institution: { id: ctx.institution.id, name: ctx.institution.name, plan: ctx.plan, status: ctx.institution.status },
    stats: { classes: classes.length, activeClasses: active, students, assignments },
    classes: classes.slice(0, 5)
  });
}
