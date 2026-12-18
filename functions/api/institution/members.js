import { json, bad } from '../_utils.js';
import { requireUser } from '../_auth.js';
import { requireStaffContext, listInstitutionMembers } from '../_org.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const ctx = await requireStaffContext(env, request, auth.user);
  if (ctx.error) return ctx.error;
  let members = await listInstitutionMembers(env, ctx.institution.id);
  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const role = String(url.searchParams.get('role') || '').trim();
  if (q) members = members.filter((m) => (m.username + ' ' + m.displayName + ' ' + m.email).toLowerCase().includes(q));
  if (role) members = members.filter((m) => m.role === role);
  return json({ ok: true, members });
}
