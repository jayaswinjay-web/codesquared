/* Shared helpers for the Student (India) verification workflow.
 *
 * ID documents live only in the private STUDENT_IDS KV namespace. They are
 * never written to public assets, logs, D1 rows or analytics. Only SHA-256
 * hashes of single-use tokens are stored in D1.
 */

import { uid, sha256Hex, randomToken, bad } from './_utils.js';
import { audit, sqlDate } from './_auth.js';

export const VERIFY_STATUSES = ['pending_upload', 'pending_review', 'approved', 'rejected', 'needs_more_info'];
export const REASON_CODES = ['not_a_student', 'name_mismatch', 'expired_id', 'unreadable', 'wrong_country', 'other'];
export const MAX_ID_BYTES = 5 * 1024 * 1024;
const TOKEN_HOURS = 48;
const VIEW_MINUTES = 5;
const VERIFY_DAYS = 365;
const PURGE_DAYS = 30;

const MAGIC = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  'image/webp': (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP',
  'application/pdf': (b) => String.fromCharCode(...b.slice(0, 4)) === '%PDF'
};
const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf'
};

export function verificationSummary(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    requestId: row.request_id || null,
    status: row.status,
    hasUpload: !!row.object_key,
    uploadedAt: row.uploaded_at || null,
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    reasonCode: row.reason_code || null,
    verifiedUntil: row.verified_until || null,
    purgeAfter: row.purge_after || null,
    purgedAt: row.purged_at || null,
    createdAt: row.created_at || null,
    username: row.username || null,
    displayName: row.display_name || null,
    email: row.email || null
  };
}

export function storageReady(env) {
  return !!env.STUDENT_IDS;
}

export function storageUnavailable() {
  return bad('Private ID storage is not configured yet. Contact the site owner.', 503);
}

export async function createToken(env, verificationId, createdBy, kind = 'upload', hours = TOKEN_HOURS) {
  const raw = randomToken(32);
  const hash = await sha256Hex(raw);
  const table = kind === 'view' ? 'student_view_tokens' : 'student_upload_tokens';
  await env.DB.prepare(
    `INSERT INTO ${table} (id, verification_id, token_hash, expires_at, created_by) VALUES (?,?,?,?,?)`
  ).bind(uid(), verificationId, hash, sqlDate(hours * 60 * 60 * 1000), createdBy || null).run();
  return { raw, hash };
}

export async function consumeToken(env, table, raw, verificationId) {
  if (!raw || String(raw).length > 200) return null;
  const hash = await sha256Hex(String(raw));
  const row = await env.DB.prepare(
    `SELECT * FROM ${table} WHERE token_hash = ? AND expires_at > datetime('now') AND used_at IS NULL`
  ).bind(hash).first();
  if (!row || (verificationId && row.verification_id !== verificationId)) return null;
  await env.DB.prepare(`UPDATE ${table} SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL`).bind(row.id).run();
  return row;
}

export function validateIdFile(bytes, mime) {
  const type = String(mime || '').split(';')[0].trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(MAGIC, type)) {
    return { error: 'Use a JPEG, PNG, WebP or PDF student ID.' };
  }
  if (!bytes || !bytes.byteLength) return { error: 'The selected file is empty.' };
  if (bytes.byteLength > MAX_ID_BYTES) return { error: 'The student ID file must be 5 MB or smaller.' };
  const head = new Uint8Array(bytes).slice(0, 12);
  if (!MAGIC[type](head)) return { error: 'The file contents do not match its file type.' };
  return { ok: true, ext: EXT[type], type };
}

export function objectKey(verificationId, ext) {
  return `student-ids/${verificationId}-${randomToken(12)}.${ext}`;
}

export function verifyUntil() { return sqlDate(VERIFY_DAYS * 24 * 60 * 60 * 1000); }
export function purgeAfter() { return sqlDate(PURGE_DAYS * 24 * 60 * 60 * 1000); }
export function viewExpiry() { return sqlDate(VIEW_MINUTES * 60 * 1000); }

/** Delete any uploaded ID whose retention window has passed (lazy purge). */
export async function purgeExpired(env, request, actor) {
  if (!env.DB || !env.STUDENT_IDS) return 0;
  let purged = 0;
  try {
    const rows = await env.DB.prepare(
      `SELECT id, object_key FROM student_verifications
       WHERE purge_after IS NOT NULL AND purge_after <= datetime('now') AND purged_at IS NULL AND object_key IS NOT NULL`
    ).all();
    for (const row of rows.results || []) {
      try { await env.STUDENT_IDS.delete(row.object_key); } catch (_) { /* still mark as purged */ }
      await env.DB.prepare(
        "UPDATE student_verifications SET object_key = NULL, purged_at = datetime('now') WHERE id = ? AND purged_at IS NULL"
      ).bind(row.id).run();
      await audit(env, request, actor, 'student_verification.purged', {
        targetType: 'student_verification', targetId: row.id, details: { reason: 'retention' }
      });
      purged++;
    }
  } catch (_) { /* purge is best-effort; it runs again on the next request */ }
  return purged;
}
