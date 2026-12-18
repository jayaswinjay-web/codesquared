import { json, bad, readJson, uid } from './_utils.js';
import { requireUser } from './_auth.js';

const STATUSES = new Set(['solved', 'attempted', 'failed', 'opened_in_compiler', 'sample_tests_passed', 'sample_tests_failed', 'marked_solved', 'lesson_read', 'error']);

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  const problemId = String(body?.problemId || '').slice(0, 100);
  const lang = String(body?.lang || '').slice(0, 30);
  const status = String(body?.status || '').slice(0, 40);
  const code = body?.code ? String(body.code).slice(0, 12000) : null;
  if (!problemId || !status) return bad('problemId and status are required.');
  if (!/^[a-zA-Z0-9_-]+$/.test(problemId)) return bad('Invalid problemId.');
  if (!STATUSES.has(status)) return bad('Unsupported submission status.');
  await env.DB.prepare('INSERT INTO submissions (id, user_id, problem_id, lang, status, code) VALUES (?,?,?,?,?,?)')
    .bind(uid(), auth.user.id, problemId, lang, status, code).run();
  return json({ ok: true });
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const rows = await env.DB.prepare('SELECT problem_id, lang, status, created_at FROM submissions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').bind(auth.user.id).all();
  return json({ ok: true, submissions: rows.results || [] });
}
