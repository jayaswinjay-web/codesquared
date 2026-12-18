import { json, bad } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const rows = await env.DB.prepare(
    'SELECT id, created_at, expires_at, ip, user_agent, last_seen_at FROM sessions WHERE user_id = ? AND expires_at > datetime(\'now\') ORDER BY created_at DESC'
  ).bind(auth.user.id).all();
  return json({
    ok: true,
    current: auth.user.sessionId,
    sessions: (rows.results || []).map((s) => ({
      id: s.id, current: s.id === auth.user.sessionId, createdAt: s.created_at, expiresAt: s.expires_at,
      ip: s.ip || '', userAgent: s.user_agent || '', lastSeenAt: s.last_seen_at || null
    }))
  });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const res = await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').bind(auth.user.id, auth.user.sessionId).run();
  await audit(env, request, auth.user, 'auth.sessions_revoked', { targetType: 'user', targetId: auth.user.id, details: { revokedOthers: true } });
  return json({ ok: true, revoked: res.meta?.changes || 0 });
}
