/* Permanently delete the signed-in account and its personal data. */
import { json, bad, readJson, sessionCookie } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';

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

  await audit(env, request, user, 'account.deleted', {
    targetType: 'user', targetId: user.id,
    details: { username: user.username, role: user.role }
  });

  // Remove personal content that would otherwise be kept by SET NULL relations.
  await env.DB.prepare('DELETE FROM submissions WHERE user_id = ?').bind(user.id).run().catch(() => {});
  // Keep an audit trail without retaining the deleted username.
  await env.DB.prepare("UPDATE audit_logs SET actor_user_id = NULL, actor_username = '[deleted]' WHERE actor_user_id = ?")
    .bind(user.id).run().catch(() => {});
  // The user row cascades to profiles, progress, sessions, class memberships,
  // identities and plan requests. Classes this user teaches (and their
  // assignments) are deleted by the classes.teacher_id cascade.
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();

  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}
