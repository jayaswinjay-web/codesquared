import { json, bad, readJson, verifyPassword, hashPassword, passwordPolicyError } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  const policyErr = passwordPolicyError(newPassword, user.username, user.email);
  if (policyErr) return bad(policyErr);
  if (currentPassword === newPassword) return bad('New password must be different from the current password.');

  const row = await env.DB.prepare('SELECT password_salt, password_hash FROM users WHERE id = ?').bind(user.id).first();
  if (!row) return bad('Account not found.', 404);
  const ok = await verifyPassword(currentPassword, row.password_salt, row.password_hash);
  if (!ok) return bad('Current password is incorrect.', 400);

  const { salt, hash } = await hashPassword(newPassword);
  await env.DB.prepare(
    "UPDATE users SET password_salt = ?, password_hash = ?, password_updated_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
  ).bind(salt, hash, user.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').bind(user.id, user.sessionId).run();
  await audit(env, request, user, 'auth.password_changed', { targetType: 'user', targetId: user.id });
  return json({ ok: true });
}
