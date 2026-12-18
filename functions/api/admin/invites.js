import { json, bad, readJson, uid, randomToken, sha256Hex, cleanEmail } from '../_utils.js';
import { audit, getInstitution } from '../_auth.js';
import { requireAdmin } from '../_admin.js';

function sqlToMs(value) {
  if (!value) return 0;
  const s = String(value);
  return Date.parse(s.includes('T') ? (s.endsWith('Z') ? s : s + 'Z') : s.replace(' ', 'T') + 'Z');
}

function inviteStatus(row, now) {
  if (row.used_at) return 'used';
  return sqlToMs(row.expires_at) <= now ? 'expired' : 'pending';
}

function mapInvite(row, now) {
  return {
    id: row.id, institutionId: row.institution_id, institutionName: row.institution_name || '',
    email: row.email || '', role: row.role, status: inviteStatus(row, now),
    expiresAt: row.expires_at, usedAt: row.used_at || null, usedBy: row.used_by || null,
    usedByUsername: row.used_by_username || '', createdBy: row.created_by || null,
    createdByUsername: row.created_by_username || '', createdAt: row.created_at
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const url = new URL(request.url);
  let institutionFilter = String(url.searchParams.get('institutionId') || '').trim();
  const statusFilter = String(url.searchParams.get('status') || '').trim().toLowerCase();

  const where = [];
  const binds = [];
  if (actor.role !== 'superadmin') {
    if (!actor.institutionId) return json({ ok: true, invites: [] });
    institutionFilter = actor.institutionId;
  }
  if (institutionFilter) {
    where.push('v.institution_id = ?');
    binds.push(institutionFilter);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await env.DB.prepare(
    `SELECT v.*, i.name AS institution_name, cu.username AS created_by_username, uu.username AS used_by_username
     FROM invites v
     LEFT JOIN institutions i ON i.id = v.institution_id
     LEFT JOIN users cu ON cu.id = v.created_by
     LEFT JOIN users uu ON uu.id = v.used_by
     ${whereSql}
     ORDER BY v.created_at DESC, v.rowid DESC LIMIT 300`
  ).bind(...binds).all();
  const now = Date.now();
  let invites = (rows.results || []).map((r) => mapInvite(r, now));
  if (statusFilter && ['pending', 'used', 'expired'].includes(statusFilter)) {
    invites = invites.filter((i) => i.status === statusFilter);
  }
  return json({ ok: true, invites });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request);
  if (auth.error) return auth.error;
  const actor = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  let institutionId = String(body.institutionId || '').trim();
  if (actor.role !== 'superadmin') {
    if (!actor.institutionId) return bad('Your admin account is not assigned to an institution.', 400);
    if (institutionId && institutionId !== actor.institutionId) return bad('You can only invite people to your own institution.', 403);
    institutionId = actor.institutionId;
  }
  if (!institutionId) return bad('Select an institution for this invitation.');
  const institution = await getInstitution(env, institutionId);
  if (!institution) return bad('Institution not found.', 404);
  if (institution.status !== 'active') return bad('This institution is suspended. Reactivate it before sending invitations.', 409);
  if (institution.sso_required) {
    return bad('This institution requires SSO-only sign-in. Members join by signing in with SSO and are assigned roles from the admin console.', 409);
  }

  const requestedRole = String(body.role || 'student').trim().toLowerCase();
  const allowedRoles = actor.role === 'superadmin' ? ['student', 'instructor', 'org_admin'] : ['student', 'instructor'];
  if (!allowedRoles.includes(requestedRole)) {
    return bad(actor.role === 'superadmin'
      ? 'Invite role must be student, instructor, or org_admin.'
      : 'Organization admins can invite students or instructors. Ask a super admin to add another organization admin.');
  }

  const rawEmail = String(body.email || '').trim();
  const email = rawEmail ? cleanEmail(rawEmail) : '';
  if (rawEmail && !email) return bad('Enter a valid email address, or leave it blank for an open invitation.');
  let expiresDays = parseInt(body.expiresDays || '7', 10);
  if (!Number.isFinite(expiresDays) || expiresDays < 1) expiresDays = 7;
  expiresDays = Math.min(30, expiresDays);

  if (institution.seat_limit !== null && institution.seat_limit !== undefined) {
    const used = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE institution_id = ?').bind(institution.id).first())?.n || 0);
    const pending = Number((await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM invites WHERE institution_id = ? AND used_at IS NULL AND expires_at > datetime('now')"
    ).bind(institution.id).first())?.n || 0);
    if (used + pending >= Number(institution.seat_limit)) {
      return bad('This institution has no seats left for new invitations. Add seats or wait for pending invitations to expire.', 409);
    }
  }

  const id = uid();
  const token = randomToken(24);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + expiresDays * 86400000).toISOString().slice(0, 19).replace('T', ' ');
  await env.DB.prepare(
    `INSERT INTO invites (id, institution_id, email, role, token_hash, created_by, expires_at)
     VALUES (?,?,?,?,?,?,?)`
  ).bind(id, institution.id, email || null, requestedRole, tokenHash, actor.id, expiresAt).run();

  const origin = new URL(request.url).origin;
  const inviteUrl = `${origin}/login?mode=register&invite=${encodeURIComponent(token)}`;
  await audit(env, request, actor, 'invite.created', {
    institutionId: institution.id, targetType: 'invite', targetId: id,
    details: { email: email || null, role: requestedRole, expiresAt, expiresDays }
  });
  const row = await env.DB.prepare(
    `SELECT v.*, i.name AS institution_name, cu.username AS created_by_username
     FROM invites v LEFT JOIN institutions i ON i.id = v.institution_id
     LEFT JOIN users cu ON cu.id = v.created_by WHERE v.id = ?`
  ).bind(id).first();
  return json({
    ok: true,
    invite: mapInvite(row || { id, institution_id: institution.id, institution_name: institution.name, email, role: requestedRole, expires_at: expiresAt, created_at: new Date().toISOString(), created_by: actor.id, created_by_username: actor.username }, Date.now()),
    code: token,
    inviteUrl
  }, 201);
}
