import { json, bad } from './_utils.js';
import { getSettings, truthy, getSessionUser } from './_auth.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const settings = await getSettings(env);
  if (!truthy(settings.leaderboard_public)) {
    const user = await getSessionUser(env, request);
    if (!user) return bad('The leaderboard is private. Sign in to view it.', 401);
  }

  // XP and solved counts are written only by accepted judge verdicts, so the
  // ranking reflects server-verified practice results.
  const rows = await env.DB.prepare(
    `SELECT u.username, u.display_name, p.xp, p.streak, i.name AS institution,
            (SELECT COUNT(DISTINCT s.problem_id) FROM submissions s
              WHERE s.user_id = u.id AND s.status = 'accepted') AS solved_count
     FROM progress p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN profiles pr ON pr.user_id = u.id
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE u.status = 'active'
       AND COALESCE(pr.leaderboard_visible, 1) = 1
       AND COALESCE(pr.is_minor, 0) = 0
       AND EXISTS (
         SELECT 1 FROM submissions s WHERE s.user_id = u.id AND s.status = 'accepted'
       )
     ORDER BY p.xp DESC, solved_count DESC, p.streak DESC, u.username ASC
     LIMIT 100`
  ).all();

  const leaderboard = (rows.results || []).map((r) => ({
    username: r.username,
    display_name: r.display_name || r.username,
    xp: Number(r.xp || 0),
    streak: Number(r.streak || 0),
    solved_count: Number(r.solved_count || 0),
    institution: r.institution || null
  }));

  return json({ ok: true, rankingAvailable: true, leaderboard });
}
