import { json, bad } from '../_utils.js';
import { audit } from '../_auth.js';
import { requireAdmin } from '../_admin.js';
import { verificationSummary, purgeExpired } from '../_student-verification.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireAdmin(env, request, ['superadmin']);
  if (auth.error) return auth.error;
  const purged = await purgeExpired(env, request, auth.user);
  if (purged) await audit(env, request, auth.user, 'student_verification.retention_sweep', { details: { purged } });

  const status = String(new URL(request.url).searchParams.get('status') || '').trim().toLowerCase();
  const allowed = ['', 'pending_upload', 'pending_review', 'approved', 'rejected', 'needs_more_info'];
  if (!allowed.includes(status)) return bad('Unknown verification status.');
  const sql = `SELECT sv.*, u.username, u.display_name, u.email, pr.requested_plan, pr.status AS request_status
               FROM student_verifications sv
               JOIN users u ON u.id = sv.user_id
               LEFT JOIN plan_requests pr ON pr.id = sv.request_id
               ${status ? 'WHERE sv.status = ?' : ''}
               ORDER BY sv.created_at DESC LIMIT 200`;
  const res = status
    ? await env.DB.prepare(sql).bind(status).all()
    : await env.DB.prepare(sql).all();
  const rows = (res.results || []).map((row) => ({
    ...verificationSummary(row),
    requestedPlan: row.requested_plan || null,
    requestStatus: row.request_status || null
  }));
  return json({ ok: true, verifications: rows, purged });
}
