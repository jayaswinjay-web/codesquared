import { json, bad } from '../_utils.js';
import { cleanText } from '../_enterprise.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const code = cleanText(new URL(request.url).searchParams.get('code'), 32).toUpperCase();
  if (code.length < 6) return bad('Enter a verification code.');
  const row = await env.DB.prepare(
    `SELECT c.verification_code, c.title, c.status, c.issued_at, c.revoked_at,
            u.display_name, u.username, i.name AS institution_name, b.name AS batch_name
     FROM certificates c
     JOIN users u ON u.id = c.user_id
     LEFT JOIN institutions i ON i.id = c.institution_id
     LEFT JOIN batches b ON b.id = c.batch_id
     WHERE c.verification_code = ?`
  ).bind(code).first();
  if (!row) return bad('No certificate was found with that code.', 404);
  return json({
    ok: true,
    certificate: {
      code: row.verification_code,
      title: row.title,
      status: row.status,
      holder: row.display_name || row.username,
      institution: row.institution_name || null,
      batch: row.batch_name || null,
      issuedAt: row.issued_at,
      revokedAt: row.revoked_at || null,
      note: row.status === 'revoked' ? 'This certificate was revoked by the issuing institution.' : null
    }
  });
}
