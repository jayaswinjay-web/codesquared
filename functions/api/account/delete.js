/* Account deletion with an impact preview and ownership transfer for taught classes. */
import { json, bad, readJson, sessionCookie } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';

async function buildImpact(env, user) {
  const rows = await env.DB.prepare(
    `SELECT c.id, c.name, c.institution_id, i.name AS institution_name,
            (SELECT COUNT(*) FROM class_members cm WHERE cm.class_id = c.id AND cm.role = 'student') AS student_count,
            (SELECT COUNT(*) FROM assignments a WHERE a.class_id = c.id) AS assignment_count
     FROM classes c
     LEFT JOIN institutions i ON i.id = c.institution_id
     WHERE c.teacher_id = ?
     ORDER BY c.created_at ASC, c.name ASC`
  ).bind(user.id).all();
  const taughtClasses = (rows.results || []).map((r) => ({
    id: r.id,
    name: r.name,
    institutionId: r.institution_id || null,
    institutionName: r.institution_name || '',
    studentCount: Number(r.student_count || 0),
    assignmentCount: Number(r.assignment_count || 0)
  }));
  const totalClasses = taughtClasses.length;
  const totalAssignments = taughtClasses.reduce((n, c) => n + c.assignmentCount, 0);
  let totalStudents = 0;
  if (totalClasses) {
    const studentRow = await env.DB.prepare(
      `SELECT COUNT(DISTINCT cm.user_id) AS n
       FROM class_members cm JOIN classes c ON c.id = cm.class_id
       WHERE c.teacher_id = ? AND cm.role = 'student'`
    ).bind(user.id).first();
    totalStudents = Number(studentRow?.n || 0);
  }

  let transferCandidates = [];
  const institutionIds = [...new Set(taughtClasses.map((c) => c.institutionId).filter(Boolean))];
  if (institutionIds.length === 1) {
    const candidateRows = await env.DB.prepare(
      `SELECT id, username, display_name, role
       FROM users
       WHERE institution_id = ? AND status = 'active' AND id <> ?
         AND role IN ('instructor', 'org_admin')
       ORDER BY CASE role WHEN 'instructor' THEN 0 ELSE 1 END, display_name ASC, username ASC
       LIMIT 100`
    ).bind(institutionIds[0], user.id).all();
    transferCandidates = (candidateRows.results || []).map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name || r.username,
      role: r.role === 'org_admin' ? 'org_admin' : 'instructor',
      roleLabel: r.role === 'org_admin' ? 'Organization admin' : 'Teacher'
    }));
  }

  return { taughtClasses, totalClasses, totalStudents, totalAssignments, transferCandidates };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const impact = await buildImpact(env, auth.user);
  return json({ ok: true, impact });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request); // session + CSRF + same-origin required
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body || String(body.confirm || '') !== 'DELETE') {
    return bad('Type DELETE to confirm account deletion.');
  }

  // Never leave the platform without an active super admin.
  if (user.role === 'superadmin') {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin' AND status = 'active'").first();
    if (Number(row?.n || 0) <= 1) {
      return bad('You are the only active super admin. Promote another account before deleting this one.', 409);
    }
  }

  const impact = await buildImpact(env, user);
  const transferTo = String(body.transferTo || '').trim();
  const acknowledged = body.acknowledgeImpact === true || body.acknowledgeImpact === 'true' || body.acknowledgeImpact === 1;
  let transferTarget = null;

  if (impact.totalClasses > 0) {
    if (transferTo) {
      transferTarget = impact.transferCandidates.find((c) => c.id === transferTo) || null;
      if (!transferTarget) {
        return bad('Choose an eligible active instructor or organization admin from the same institution as the classes you teach, or confirm deletion of those classes.', 400);
      }
    } else if (!acknowledged) {
      return json({
        ok: false,
        code: 'has_taught_classes',
        error: 'You teach classes. Transfer them to a colleague or confirm that the classes and their assignments will be deleted.',
        impact
      }, 409);
    }
  }

  await audit(env, request, user, 'account.deleted', {
    targetType: 'user', targetId: user.id,
    details: {
      username: user.username,
      role: user.role,
      taughtClasses: impact.totalClasses,
      transferredTo: transferTarget ? transferTarget.username : null,
      acknowledgedClassDeletion: !transferTarget && impact.totalClasses > 0 ? true : false
    }
  });

  if (transferTarget) {
    for (const cls of impact.taughtClasses) {
      await env.DB.prepare("UPDATE classes SET teacher_id = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(transferTarget.id, cls.id).run();
      await env.DB.prepare(
        `INSERT INTO class_members (class_id, user_id, role) VALUES (?, ?, 'teacher')
         ON CONFLICT(class_id, user_id) DO UPDATE SET role = 'teacher'`
      ).bind(cls.id, transferTarget.id).run();
    }
    await audit(env, request, user, 'class.ownership_transferred', {
      institutionId: (impact.taughtClasses[0] && impact.taughtClasses[0].institutionId) || undefined,
      targetType: 'user', targetId: transferTarget.id,
      details: { from: user.username, to: transferTarget.username, classIds: impact.taughtClasses.map((c) => c.id) }
    });
  }

  // Remove personal content that would otherwise be kept by SET NULL relations.
  await env.DB.prepare('DELETE FROM submissions WHERE user_id = ?').bind(user.id).run().catch(() => {});
  // Keep an audit trail without retaining the deleted username.
  await env.DB.prepare("UPDATE audit_logs SET actor_user_id = NULL, actor_username = '[deleted]' WHERE actor_user_id = ?")
    .bind(user.id).run().catch(() => {});
  // The user row cascades to profiles, progress, sessions, class memberships,
  // identities and plan requests. Classes that were not transferred are deleted
  // by the classes.teacher_id cascade only after explicit acknowledgement.
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();

  return json({
    ok: true,
    transferredClasses: transferTarget ? impact.totalClasses : 0,
    transferredTo: transferTarget ? transferTarget.id : null,
    deletedClasses: transferTarget ? 0 : impact.totalClasses
  }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}
