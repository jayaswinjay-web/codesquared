import { json, bad } from '../_utils.js';
import { requireUser, audit } from '../_auth.js';

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const postId = String(params.id || '').trim();
  const post = await env.DB.prepare("SELECT id, status FROM problem_posts WHERE id = ?").bind(postId).first();
  if (!post || post.status !== 'visible') return bad('Post not found.', 404);
  const existing = await env.DB.prepare('SELECT 1 AS ok FROM problem_post_votes WHERE post_id = ? AND user_id = ?')
    .bind(postId, auth.user.id).first();
  if (existing) {
    await env.DB.prepare('DELETE FROM problem_post_votes WHERE post_id = ? AND user_id = ?').bind(postId, auth.user.id).run();
  } else {
    await env.DB.prepare('INSERT INTO problem_post_votes (post_id, user_id) VALUES (?,?)').bind(postId, auth.user.id).run();
  }
  const countRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM problem_post_votes WHERE post_id = ?').bind(postId).first();
  return json({ ok: true, voted: !existing, votes: Number(countRow?.n || 0) });
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const postId = String(params.id || '').trim();
  const post = await env.DB.prepare('SELECT id, user_id, problem_id, kind FROM problem_posts WHERE id = ?').bind(postId).first();
  if (!post) return bad('Post not found.', 404);
  const isOwner = post.user_id && post.user_id === auth.user.id;
  const isSuper = auth.user.role === 'superadmin';
  if (!isOwner && !isSuper) return bad('You can only delete your own posts.', 403);
  await env.DB.prepare(
    "UPDATE problem_post_reports SET status = 'actioned', reviewed_by = ?, reviewed_at = datetime('now') WHERE post_id = ? AND status = 'open'"
  ).bind(auth.user.id, postId).run();
  await env.DB.prepare('DELETE FROM problem_posts WHERE id = ?').bind(postId).run();
  if (!isOwner && isSuper) {
    await audit(env, request, auth.user, 'discussion.deleted', {
      targetType: 'problem_post', targetId: postId,
      details: { problemId: post.problem_id, kind: post.kind }
    });
  }
  return json({ ok: true });
}
