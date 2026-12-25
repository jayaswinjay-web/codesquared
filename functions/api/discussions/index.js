import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, rateLimit } from '../_auth.js';

const ALLOWED_LANGS = new Set(['python', 'javascript', 'c', 'cpp', 'java', 'csharp', 'node', 'react', 'sql', 'typescript', 'go', 'rust', 'jts']);

function mapPost(row, viewer) {
  const mine = !!(row.user_id && viewer && row.user_id === viewer.id);
  return {
    id: row.id,
    problemId: row.problem_id,
    kind: row.kind === 'solution' ? 'solution' : 'discussion',
    title: row.title || '',
    body: row.body || '',
    code: row.code || null,
    language: row.language || null,
    createdAt: row.created_at,
    author: row.username ? { username: row.username, displayName: row.display_name || row.username } : null,
    votes: Number(row.votes || 0),
    voted: Number(row.voted || 0) === 1,
    reported: Number(row.reported || 0) === 1,
    mine,
    canDelete: mine || !!(viewer && viewer.role === 'superadmin')
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const problemId = String(url.searchParams.get('problemId') || '').trim();
  if (!/^p\d{3,4}$/.test(problemId)) return bad('Choose a valid problem.');
  const kind = String(url.searchParams.get('kind') || '').trim();
  const filterKind = kind === 'discussion' || kind === 'solution' ? kind : '';
  const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || 30) || 30));
  const rows = await env.DB.prepare(
    `SELECT p.*, u.username, u.display_name,
       (SELECT COUNT(*) FROM problem_post_votes v WHERE v.post_id = p.id) AS votes,
       EXISTS(SELECT 1 FROM problem_post_votes v2 WHERE v2.post_id = p.id AND v2.user_id = ?) AS voted,
       EXISTS(SELECT 1 FROM problem_post_reports r WHERE r.post_id = p.id AND r.reporter_user_id = ? AND r.status = 'open') AS reported
     FROM problem_posts p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.problem_id = ? AND p.status = 'visible' AND (? = '' OR p.kind = ?)
     ORDER BY p.created_at DESC, p.rowid DESC LIMIT ?`
  ).bind(auth.user.id, auth.user.id, problemId, filterKind, filterKind, limit).all();
  return json({
    ok: true,
    posts: (rows.results || []).map((r) => mapPost(r, auth.user))
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const problemId = String(body.problemId || '').trim();
  if (!/^p\d{3,4}$/.test(problemId)) return bad('Choose a valid problem.');
  const kind = body.kind === 'solution' ? 'solution' : 'discussion';
  const title = String(body.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const text = String(body.body || '').trim().slice(0, 4000);
  const code = body.code == null ? '' : String(body.code).trim().slice(0, 8000);
  let language = String(body.language || '').trim().toLowerCase().slice(0, 20);
  if (kind === 'discussion') {
    if (text.length < 2) return bad('Write a question or comment first.');
  } else {
    if (code.length < 10) return bad('Paste your solution code (at least 10 characters).');
    if (!ALLOWED_LANGS.has(language)) return bad('Choose a supported solution language.');
  }
  const limited = await rateLimit(env, 'discussion:' + auth.user.id, 20, 3600);
  if (!limited.allowed) return bad('Too many posts. Try again shortly.', 429, { retryAfter: limited.retryAfter });

  const id = uid();
  await env.DB.prepare(
    `INSERT INTO problem_posts (id, problem_id, user_id, kind, title, body, code, language)
     VALUES (?,?,?,?,?,?,?,?)`
  ).bind(id, problemId, auth.user.id, kind, title, kind === 'solution' ? text : text, kind === 'solution' ? code : null, kind === 'solution' ? language : null).run();
  const row = await env.DB.prepare(
    `SELECT p.*, u.username, u.display_name, 0 AS votes, 0 AS voted
     FROM problem_posts p LEFT JOIN users u ON u.id = p.user_id WHERE p.id = ?`
  ).bind(id).first();
  return json({ ok: true, post: mapPost(row, auth.user) }, 201);
}
