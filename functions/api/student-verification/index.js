import { json, bad, sha256Hex } from '../_utils.js';
import { requireUser } from '../_auth.js';
import { verificationSummary, purgeExpired } from '../_student-verification.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  await purgeExpired(env, request, user);

  const row = await env.DB.prepare(
    `SELECT sv.*, u.username, u.display_name, u.email
     FROM student_verifications sv JOIN users u ON u.id = sv.user_id WHERE sv.user_id = ?`
  ).bind(user.id).first();

  let token = null;
  const raw = String(new URL(request.url).searchParams.get('token') || '').slice(0, 200);
  if (raw) {
    const hash = await sha256Hex(raw);
    const tokenRow = await env.DB.prepare(
      `SELECT t.id, t.verification_id, t.expires_at
       FROM student_upload_tokens t JOIN student_verifications v ON v.id = t.verification_id
       WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > datetime('now') AND v.user_id = ?`
    ).bind(hash, user.id).first();
    token = tokenRow
      ? { valid: true, verificationId: tokenRow.verification_id, expiresAt: tokenRow.expires_at }
      : { valid: false };
  }

  const pending = await env.DB.prepare(
    "SELECT id, requested_plan, status, created_at FROM plan_requests WHERE user_id = ? AND requested_plan = 'student_india' AND status = 'pending' ORDER BY created_at DESC LIMIT 1"
  ).bind(user.id).first();

  return json({
    ok: true,
    verification: verificationSummary(row),
    pendingRequest: pending ? { id: pending.id, plan: pending.requested_plan, status: pending.status, createdAt: pending.created_at } : null,
    token
  });
}
