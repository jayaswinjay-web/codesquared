import { json, bad } from './_utils.js';
import { getSettings, truthy } from './_auth.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const settings = await getSettings(env);
  if (!truthy(settings.leaderboard_public)) {
    // Signed-in users can still view the leaderboard; anonymous visitors cannot.
    const { getSessionUser } = await import('./_auth.js');
    const user = await getSessionUser(env, request);
    if (!user) return bad('The leaderboard is private on this deployment. Sign in to view it.', 401);
  }
  const rows = await env.DB.prepare(`
    SELECT u.username, u.display_name, u.institution_id, i.name AS institution_name, p.xp, p.streak,
      (SELECT COUNT(*) FROM submissions s WHERE s.user_id = u.id AND s.status = 'solved') AS solved_count
    FROM users u
    LEFT JOIN progress p ON p.user_id = u.id
    LEFT JOIN institutions i ON i.id = u.institution_id
    WHERE u.status = 'active'
    ORDER BY COALESCE(p.xp, 0) DESC, solved_count DESC, u.username ASC
    LIMIT 50
  `).all();
  const leaderboard = (rows.results || []).map((r) => ({
    username: r.username, display_name: r.display_name, xp: r.xp || 0, streak: r.streak || 0,
    solved_count: r.solved_count || 0, institution: r.institution_name || null
  }));
  return json({ ok: true, leaderboard });
}
