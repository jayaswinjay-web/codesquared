import { json, bad, readJson, sha256Hex, normalizeRole } from '../_utils.js';
import { requireUser, checkSeatAvailable, audit, getPublicUserById } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const token = String(body.inviteCode || body.code || '').trim();
  if (!token) return bad('An invitation code is required.');
  if (user.role === 'superadmin') return bad('Super admin accounts cannot join institutions through an invitation.', 403);
  if (user.institutionId) return bad('You already belong to an institution.', 409);

  const hash = await sha256Hex(token);
  const invite = await env.DB.prepare(
    "SELECT * FROM invites WHERE token_hash = ? AND used_at IS NULL AND expires_at > datetime('now')"
  ).bind(hash).first();
  if (!invite) return bad('This invitation code is invalid, used, or expired.', 400);
  if (invite.email && invite.email.toLowerCase() !== String(user.email || '').toLowerCase()) {
    return bad('This invitation was issued for a different email address.', 403);
  }
  const institution = await env.DB.prepare('SELECT * FROM institutions WHERE id = ?').bind(invite.institution_id).first();
  if (!institution) return bad('The institution for this invitation no longer exists.', 400);
  if (institution.status !== 'active') return bad('This institution is suspended.', 403);
  if (institution.sso_required) {
    return bad('This organization requires SSO sign-in. Ask your administrator to assign your role after you sign in with SSO.', 403);
  }
  const seat = await checkSeatAvailable(env, institution);
  if (!seat.ok) return bad(seat.error, 409);

  let role = normalizeRole(invite.role);
  if (role === 'superadmin') role = 'student';
  if (!['student', 'instructor', 'org_admin'].includes(role)) role = 'student';
  await env.DB.prepare("UPDATE users SET institution_id = ?, role = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(institution.id, role, user.id).run();
  await env.DB.prepare("UPDATE invites SET used_at = datetime('now'), used_by = ? WHERE id = ?").bind(user.id, invite.id).run();
  const updated = await getPublicUserById(env, user.id);
  await audit(env, request, user, 'institution.joined', {
    targetType: 'institution', targetId: institution.id, institutionId: institution.id, details: { role, inviteId: invite.id }
  });
  return json({ ok: true, user: updated });
}
