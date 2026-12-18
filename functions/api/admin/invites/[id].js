import { json, bad } from '../../_utils.js';
import { audit } from '../../_auth.js';
import { requireAdmin } from '../../_admin.js';

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const invite = await env.DB.prepare('SELECT * FROM invites WHERE id = ?').bind(params.id).first();
  if (!invite) return bad('Invitation not found.', 404);
  if (actor.role !== 'superadmin' && invite.institution_id !== actor.institutionId) {
    return bad('You do not have access to this invitation.', 403);
  }
  if (invite.used_at) return bad('This invitation was already used and is kept for audit history.', 409);
  await env.DB.prepare('DELETE FROM invites WHERE id = ?').bind(invite.id).run();
  await audit(env, request, actor, 'invite.revoked', {
    institutionId: invite.institution_id, targetType: 'invite', targetId: invite.id,
    details: { email: invite.email || null, role: invite.role }
  });
  return json({ ok: true });
}
