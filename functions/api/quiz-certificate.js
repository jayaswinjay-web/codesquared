import { json, bad, readJson, uid } from './_utils.js';
import { requireUser, rateLimit, audit } from './_auth.js';

/* Verifiable Quiz Sprint certificates.
 * GET  /api/quiz-certificate?code=QC-XXXX-XXXX  -> public verification
 * POST /api/quiz-certificate                    -> issue a record for the signed-in user
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TITLE = 'CODE SQUARED Quiz Sprint — Certificate of Completion';
const MIN_ANSWERED = 5;
const MAX_ANSWERED = 500;

function cleanCode(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
}

function cleanHolder(value) {
  return String(value || '').replace(/[<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'CODE SQUARED learner';
}

function randomCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 8; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return 'QC-' + out.slice(0, 4) + '-' + out.slice(4);
}

function certificateView(row, origin) {
  const active = !row.revoked_at && row.status !== 'revoked';
  const code = row.verification_code;
  const verifyPath = '/verify?code=' + encodeURIComponent(code);
  return {
    code,
    title: TITLE,
    holder: row.holder_name,
    score: Number(row.score || 0),
    answered: Number(row.answered || 0),
    issuedAt: row.issued_at,
    status: active ? 'active' : 'revoked',
    revokedAt: row.revoked_at || null,
    revokedReason: row.revoked_reason || null,
    verifyPath,
    verifyUrl: origin + verifyPath
  };
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const url = new URL(request.url);
  const code = cleanCode(url.searchParams.get('code'));
  if (code.length < 6) return bad('Enter a certificate ID to verify.', 400);
  const row = await env.DB.prepare(
    `SELECT verification_code, holder_name, score, answered, issued_at, revoked_at, revoked_reason
     FROM quiz_certificates WHERE verification_code = ?`
  ).bind(code).first();
  if (!row) return bad('No CODE SQUARED certificate was found with that ID.', 404);
  return json({ ok: true, certificate: certificateView(row, url.origin) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const score = Number(body.score);
  const answered = Number(body.answered);
  if (!Number.isInteger(score) || !Number.isInteger(answered)) {
    return bad('Score and answered question counts are required.', 400);
  }
  if (answered < MIN_ANSWERED) return bad('Answer at least ' + MIN_ANSWERED + ' questions to earn a certificate.', 400);
  if (answered > MAX_ANSWERED) return bad('Too many questions in one quiz result.', 400);
  if (score < 0 || score > answered) return bad('Score must be between 0 and the number of answered questions.', 400);

  const limited = await rateLimit(env, 'quiz-certificate:' + user.id, 20, 3600);
  if (limited && limited.allowed === false) return bad('Too many certificates requested. Try again later.', 429);

  const id = uid();
  const holder = cleanHolder(user.displayName || user.username);
  let inserted = false;
  for (let attempt = 0; attempt < 6 && !inserted; attempt++) {
    const code = randomCode();
    try {
      await env.DB.prepare(
        `INSERT INTO quiz_certificates (id, verification_code, user_id, holder_name, score, answered, evidence_json)
         VALUES (?,?,?,?,?,?,?)`
      ).bind(
        id, code, user.id, holder, score, answered,
        JSON.stringify({ source: 'quiz-sprint', questionSource: 'CODE SQUARED lesson quizzes', scope: 'browser practice game' })
      ).run();
      inserted = true;
    } catch (err) {
      if (!/UNIQUE/i.test(String((err && err.message) || ''))) throw err;
    }
  }
  if (!inserted) return bad('Could not allocate a certificate ID. Try again.', 500);

  const row = await env.DB.prepare(
    `SELECT verification_code, holder_name, score, answered, issued_at, revoked_at, revoked_reason
     FROM quiz_certificates WHERE id = ?`
  ).bind(id).first();
  await audit(env, request, user, 'quiz_certificate.issue', {
    targetType: 'quiz_certificate', targetId: id, details: { score, answered }
  });
  return json({ ok: true, certificate: certificateView(row, new URL(request.url).origin) }, 201);
}
