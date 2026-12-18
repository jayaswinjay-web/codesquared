import { json } from './_utils.js';
import { getSessionUser, publicUser } from './_auth.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ ok: true, user: null, db: false });
  const user = await getSessionUser(env, request);
  if (!user) return json({ ok: true, user: null });
  return json({ ok: true, user: publicUser(user), csrfToken: user.csrfToken });
}
