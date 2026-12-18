import { json, bad, readJson, cleanDisplayName } from './_utils.js';
import { requireUser, audit, publicUser } from './_auth.js';

function cleanUrl(v) {
  const s = String(v || '').trim().slice(0, 200);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch { return null; }
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const row = await env.DB.prepare('SELECT bio, country, github_url, website_url FROM profiles WHERE user_id = ?').bind(auth.user.id).first();
  const identities = await env.DB.prepare('SELECT provider, email, created_at, last_login_at FROM user_identities WHERE user_id = ?').bind(auth.user.id).all();
  return json({
    ok: true,
    user: publicUser(auth.user),
    profile: {
      bio: row?.bio || '', country: row?.country || '',
      githubUrl: row?.github_url || '', websiteUrl: row?.website_url || ''
    },
    identities: (identities.results || []).map((i) => ({ provider: i.provider, email: i.email, createdAt: i.created_at, lastLoginAt: i.last_login_at }))
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const displayName = cleanDisplayName(body.displayName, auth.user.displayName);
  const bio = String(body.bio || '').trim().slice(0, 600);
  const country = String(body.country || '').trim().slice(0, 60);
  const githubUrl = cleanUrl(body.githubUrl);
  const websiteUrl = cleanUrl(body.websiteUrl);
  if (githubUrl === null || websiteUrl === null) return bad('Links must start with http:// or https://.');
  await env.DB.prepare('UPDATE users SET display_name = ?, updated_at = datetime(\'now\') WHERE id = ?').bind(displayName, auth.user.id).run();
  await env.DB.prepare(
    `INSERT INTO profiles (user_id, bio, country, github_url, website_url) VALUES (?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio, country=excluded.country, github_url=excluded.github_url, website_url=excluded.website_url`
  ).bind(auth.user.id, bio, country, githubUrl, websiteUrl).run();
  await audit(env, request, auth.user, 'profile.updated', { targetType: 'user', targetId: auth.user.id });
  return json({
    ok: true,
    profile: { bio, country, githubUrl, websiteUrl },
    user: { ...publicUser(auth.user), displayName }
  });
}
