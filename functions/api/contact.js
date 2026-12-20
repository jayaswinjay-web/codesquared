/* Public contact form endpoint. Stores messages for administrator review;
 * no email delivery is performed by this endpoint. */
import { json, bad, readJson, uid, cleanEmail, getIp } from './_utils.js';
import { isSameOrigin, rateLimit, verifyTurnstile, getSessionUser, audit } from './_auth.js';

const ALLOWED_ROLES = new Set(['', 'student', 'instructor', 'administrator', 'other']);
const ALLOWED_PLANS = new Set([
  'general', 'single_user', 'student_india', 'institution_100', 'institution_300', 'enterprise'
]);
const PLAN_ALIASES = { institution: 'institution_100' };

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  if (!isSameOrigin(request)) return bad('Cross-origin request blocked.', 403);

  const rl = await rateLimit(env, 'contact:' + (getIp(request) || 'unknown'), 5, 3600);
  if (!rl.allowed) {
    return bad('Too many messages from this connection. Try again later.', 429, { retryAfter: rl.retryAfter });
  }

  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');

  // Honeypot field: bots that fill it get a generic success response and nothing is stored.
  if (String(body.website || '').trim() !== '') {
    return json({ ok: true, request: { id: null, status: 'new' } }, 201);
  }

  const turnstile = await verifyTurnstile(env, request, body.turnstileToken);
  if (!turnstile.ok) return bad(turnstile.error, 400);

  const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (name.length < 2) return bad('Enter your name (2–80 characters).');
  const email = cleanEmail(body.email);
  if (!email) return bad('Enter a valid email address.');

  let role = String(body.role || '').trim().toLowerCase().slice(0, 40);
  if (!ALLOWED_ROLES.has(role)) return bad('Choose a valid role from the list.');
  let plan = String(body.plan || 'general').trim().toLowerCase().slice(0, 40) || 'general';
  if (PLAN_ALIASES[plan]) plan = PLAN_ALIASES[plan];
  if (!ALLOWED_PLANS.has(plan)) return bad('Choose a valid plan or topic from the list.');

  const institutionSize = String(body.institutionSize || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const message = String(body.message || '').trim().slice(0, 2000);
  if (message.length < 10) return bad('Enter a message of at least 10 characters.');
  if (message.length > 2000) return bad('Messages must be 2000 characters or fewer.');

  const sessionUser = await getSessionUser(env, request);
  const id = uid();
  await env.DB.prepare(
    `INSERT INTO contact_requests
       (id, user_id, name, email, role, plan, institution_size, message, status, ip, user_agent)
     VALUES (?,?,?,?,?,?,?,?, 'new', ?, ?)`
  ).bind(
    id, sessionUser ? sessionUser.id : null, name, email, role, plan, institutionSize, message,
    getIp(request) || null, (request.headers.get('User-Agent') || '').slice(0, 240)
  ).run();

  await audit(env, request, sessionUser || null, 'contact.submitted', {
    targetType: 'contact_request', targetId: id,
    details: { plan, role: role || 'unspecified', signedIn: !!sessionUser }
  });

  return json({ ok: true, request: { id, status: 'new' } }, 201);
}
