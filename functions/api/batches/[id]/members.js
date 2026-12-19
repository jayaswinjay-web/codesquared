import { json, bad, readJson } from '../../_utils.js';
import { audit } from '../../_auth.js';
import {
  cleanText, requireStaff, getBatchForStaff, staffUserIds, loadProgressMap
} from '../../_enterprise.js';

async function context(request, env) {
  const staff = await requireStaff(env, request);
  if (staff.error) return staff;
  const id = decodeURIComponent(new URL(request.url).pathname.split('/').filter(Boolean).slice(-2, -1)[0] || '');
  const found = await getBatchForStaff(env, request, staff.user, id);
  if (found.error) return found;
  return { ...staff, ...found };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const ctx = await context(request, env);
  if (ctx.error) return ctx.error;
  const rows = await env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.email, u.role, bm.role AS batch_role, bm.joined_at,
            p.solved_json, p.xp, p.streak
     FROM batch_members bm JOIN users u ON u.id = bm.user_id
     LEFT JOIN progress p ON p.user_id = u.id
     WHERE bm.batch_id = ? ORDER BY bm.joined_at DESC LIMIT 1000`
  ).bind(ctx.batch.id).all();
  const members = (rows.results || []).map((r) => {
    let solved = {};
    try { const v = JSON.parse(r.solved_json || '{}'); if (v && typeof v === 'object') solved = v; } catch (_) {}
    return {
      id: r.id, username: r.username, displayName: r.display_name || r.username, email: r.email || '',
      role: r.role, batchRole: r.batch_role, joinedAt: r.joined_at,
      solvedCount: Object.keys(solved).length, xp: Number(r.xp || 0), streak: Number(r.streak || 0)
    };
  });
  return json({ ok: true, members });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const ctx = await context(request, env);
  if (ctx.error) return ctx.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const ids = await staffUserIds(env, ctx.institutionId, body.users || body.userIds || body.userId);
  if (!ids.length) return bad('No matching students were found in this institution. Use an exact username or email.');
  const role = String(body.role || 'student') === 'teacher' ? 'teacher' : 'student';
  let added = 0;
  for (const id of ids) {
    const res = await env.DB.prepare(
      'INSERT OR IGNORE INTO batch_members (batch_id, user_id, role, added_by) VALUES (?,?,?,?)'
    ).bind(ctx.batch.id, id, role, ctx.user.id).run();
    added += Number(res.meta?.changes || 0);
  }
  await audit(env, request, ctx.user, 'batch.members.add', {
    institutionId: ctx.institutionId, targetType: 'batch', targetId: ctx.batch.id, details: { count: added, role }
  });
  return json({ ok: true, added, requested: ids.length });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const ctx = await context(request, env);
  if (ctx.error) return ctx.error;
  const url = new URL(request.url);
  const body = await readJson(request).catch(() => null);
  const raw = url.searchParams.get('userId') || (body && (body.userId || body.userIds));
  const ids = await staffUserIds(env, ctx.institutionId, raw);
  if (!ids.length) return bad('No matching member was found.');
  let removed = 0;
  for (const id of ids) {
    const res = await env.DB.prepare('DELETE FROM batch_members WHERE batch_id = ? AND user_id = ?').bind(ctx.batch.id, id).run();
    removed += Number(res.meta?.changes || 0);
  }
  await audit(env, request, ctx.user, 'batch.members.remove', {
    institutionId: ctx.institutionId, targetType: 'batch', targetId: ctx.batch.id, details: { count: removed }
  });
  return json({ ok: true, removed });
}
