import { json, bad } from './_utils.js';
import { getSettings, truthy, getSessionUser } from './_auth.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const settings = await getSettings(env);
  if (!truthy(settings.leaderboard_public)) {
    const user = await getSessionUser(env, request);
    if (!user) return bad('The leaderboard is private on this deployment. Sign in to view it.', 401);
  }

  // Progress and submission statuses are currently client-reported. Ranking
  // those values lets a modified browser award itself arbitrary XP/solves.
  // Keep the endpoint and privacy behaviour, but publish no ranks until a
  // trusted server-side judging pipeline can write verified results.
  return json({
    ok: true,
    rankingAvailable: false,
    reason: 'Rankings are paused until submissions can be verified server-side. Personal practice progress remains available.',
    leaderboard: []
  });
}
