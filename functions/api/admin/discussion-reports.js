import { json, bad, readJson } from '../_utils.js';
import { audit } from '../_auth.js';
import { requireAdmin } from '../_admin.js';

const STATUSES = new Set(['open', 'dismissed', 'actioned']);

function mapReport(r) {
  return {
    id: r.id,
    postId: r.post_id,
    problemId: r.live_problem_id || r.problem_id || '',
    reporterUsername: r.reporter_username || '',
    reason: r.reason || '',
    postKind: r.post_kind === 'solution' ? 'solution' : 'discussion',
    postTitle: r.post_title || '',
    postExcerpt: r.post_excerpt || '',
    postAuthor: r.post_author || '',
    status: r.status,
    postExists: Number(r.post_exists || 0) === 1,
    createdAt: r.created_at,
    reviewedAt: r.reviewed_at || null,
    reviewerUsername: r.reviewer_username || ''
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const rawStatus = String(url.searchParams.get('status') || 'open').trim().toLowerCase();
  const status = STATUSES.has(rawStatus) ? rawStatus : '';

  const rows = await env.DB.prepare(
    `SELECT r.*, ru.username AS reporter_username, mu.username AS reviewer_username,
            p.id AS live_post_id, CASE WHEN p.id IS NULL THEN 0 ELSE 1 END AS post_exists
     FROM problem_post_reports r
     LEFT JOIN users ru ON ru.id = r.reporter_user_id
     LEFT JOIN users mu ON mu.id = r.reviewed_by
     LEFT JOIN problem_posts p ON p.id = r.post_id
     WHERE (? = '' OR r.status = ?)
     ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC
     LIMIT 200`
  ).bind(status, status).all();
  const openRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM problem_post_reports WHERE status = 'open'").first();
  return json({
    ok: true,
    reports: (rows.results || []).map(mapReport),
    openCount: Number(openRow?.n || 0)
  });
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const id = String(body.id || '').trim();
  const action = String(body.action || '').trim().toLowerCase();
  if (!id) return bad('Choose a report.');
  if (!['dismiss', 'remove'].includes(action)) return bad('Action must be "dismiss" or "remove".');

  const report = await env.DB.prepare('SELECT * FROM problem_post_reports WHERE id = ?').bind(id).first();
  if (!report) return bad('Report not found.', 404);
  if (report.status !== 'open') return bad('This report has already been reviewed.', 409);

  if (action === 'dismiss') {
    const res = await env.DB.prepare(
      "UPDATE problem_post_reports SET status = 'dismissed', reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ? AND status = 'open'"
    ).bind(auth.user.id, id).run();
    if (!res.meta?.changes) return bad('This report has already been reviewed.', 409);
    await audit(env, request, auth.user, 'discussion_report.dismissed', {
      targetType: 'problem_post_report', targetId: id,
      details: { postId: report.post_id, problemId: report.problem_id }
    });
    return json({ ok: true, report: { id, status: 'dismissed' } });
  }

  const post = await env.DB.prepare('SELECT id, user_id, problem_id, kind FROM problem_posts WHERE id = ?').bind(report.post_id).first();
  await env.DB.prepare(
    "UPDATE problem_post_reports SET status = 'actioned', reviewed_by = ?, reviewed_at = datetime('now') WHERE post_id = ? AND status = 'open'"
  ).bind(auth.user.id, report.post_id).run();
  if (post) {
    await env.DB.prepare('DELETE FROM problem_posts WHERE id = ?').bind(report.post_id).run();
    await audit(env, request, auth.user, 'discussion.deleted', {
      targetType: 'problem_post', targetId: report.post_id,
      details: { problemId: post.problem_id, kind: post.kind, viaReport: id }
    });
  }
  await audit(env, request, auth.user, 'discussion_report.actioned', {
    targetType: 'problem_post_report', targetId: id,
    details: { postId: report.post_id, problemId: report.problem_id, postDeleted: !!post }
  });
  return json({ ok: true, report: { id, status: 'actioned' }, postDeleted: !!post });
}
