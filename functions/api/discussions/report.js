import { json, bad, readJson, uid } from '../_utils.js';
import { requireUser, rateLimit, audit } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const postId = String(body.postId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(postId)) return bad('Choose a valid post.');
  const reason = String(body.reason || '').replace(/\s+/g, ' ').trim().slice(0, 300);

  const post = await env.DB.prepare(
    `SELECT p.id, p.problem_id, p.user_id, p.kind, p.title, p.body, p.code, u.username
     FROM problem_posts p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.id = ? AND p.status = 'visible'`
  ).bind(postId).first();
  if (!post) return bad('Post not found.', 404);
  if (post.user_id && post.user_id === auth.user.id) return bad('You cannot report your own post.');

  const limited = await rateLimit(env, 'discussion-report:' + auth.user.id, 20, 3600);
  if (!limited.allowed) return bad('Too many reports. Try again shortly.', 429, { retryAfter: limited.retryAfter });

  const excerpt = String(post.body || post.code || post.title || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  const postAuthor = post.username || '';
  const reportId = uid();
  const existing = await env.DB.prepare(
    'SELECT id FROM problem_post_reports WHERE post_id = ? AND reporter_user_id = ?'
  ).bind(postId, auth.user.id).first();
  if (existing) {
    await env.DB.prepare(
      `UPDATE problem_post_reports
       SET reason = ?, status = 'open', reviewed_by = NULL, reviewed_at = NULL,
           problem_id = ?, post_kind = ?, post_title = ?, post_excerpt = ?, post_author = ?,
           created_at = datetime('now')
       WHERE id = ?`
    ).bind(reason, post.problem_id, post.kind === 'solution' ? 'solution' : 'discussion', post.title || '', excerpt, postAuthor, existing.id).run();
    return json({ ok: true, reported: true, reportId: existing.id });
  }

  await env.DB.prepare(
    `INSERT INTO problem_post_reports
       (id, post_id, problem_id, reporter_user_id, reason, post_kind, post_title, post_excerpt, post_author)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).bind(
    reportId, postId, post.problem_id, auth.user.id, reason,
    post.kind === 'solution' ? 'solution' : 'discussion', post.title || '', excerpt, postAuthor
  ).run();

  await audit(env, request, auth.user, 'discussion.reported', {
    targetType: 'problem_post', targetId: postId,
    details: { reportId, problemId: post.problem_id, kind: post.kind === 'solution' ? 'solution' : 'discussion' }
  });
  return json({ ok: true, reported: true, reportId }, 201);
}
