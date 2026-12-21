/* Shared low-level helpers for CODE SQUARED Pages Functions. */

export const ROLES = ['superadmin', 'org_admin', 'instructor', 'student'];

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
}

export function bad(message, status = 400, extra = {}) {
  return json({ ok: false, error: message, ...extra }, status);
}

export async function readJson(request) {
  try {
    const data = await request.json();
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

export function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
}

export function base64UrlEncode(input) {
  let bytes;
  if (typeof input === 'string') bytes = new TextEncoder().encode(input);
  else bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

export async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getCookie(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(new RegExp('(?:^|;\\s*)' + name.replace(/[-.]/g, '\\$&') + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

export function sessionCookie(token, maxAgeSeconds) {
  const parts = [`code2_session=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (maxAgeSeconds <= 0) parts.push('Max-Age=0');
  else parts.push(`Max-Age=${maxAgeSeconds}`);
  if (maxAgeSeconds > 0) parts.push('Secure');
  return parts.join('; ');
}

export function ssoStateCookie(state, maxAgeSeconds = 600) {
  const parts = [`code2_sso_state=${encodeURIComponent(state)}`, 'Path=/api/auth/sso/oidc', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (maxAgeSeconds > 0) parts.push('Secure');
  return parts.join('; ');
}

export function clearSsoStateCookie() {
  return ssoStateCookie('', 0);
}

export function getIp(request) {
  return (request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '').split(',')[0].trim().slice(0, 64);
}

export function constantTimeEqual(a, b) {
  const x = String(a ?? '');
  const y = String(b ?? '');
  let diff = x.length ^ y.length;
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function cleanUsername(u) {
  return String(u || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
}

export function cleanEmail(e) {
  const email = String(e || '').trim().toLowerCase();
  if (!email || email.length > 254) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return '';
  return email;
}

export function cleanDisplayName(n, fallback = '') {
  const s = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return s || fallback;
}

export function normalizeRole(role) {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'admin' || r === 'orgadmin') return 'org_admin';
  if (r === 'teacher') return 'instructor';
  if (r === 'user' || r === '') return 'student';
  return ROLES.includes(r) ? r : 'student';
}

export function slugify(s) {
  return String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
}

const SAFE_RETURN_EXACT = new Set([
  '/', '/profile', '/account', '/dashboard', '/student', '/subscription', '/batches', '/awards',
  '/certificate', '/admin', '/institution', '/leaderboard', '/compete', '/contests', '/interview',
  '/challenges', '/games', '/community', '/pricing', '/about', '/privacy', '/terms', '/contact',
  '/student-verification'
]);
const SAFE_RETURN_BASES = ['/learn', '/practice', '/problem'];

export function isAllowedReturnPath(pathname) {
  let p = String(pathname || '');
  if (!p || p.charAt(0) !== '/') return false;
  if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
  if (SAFE_RETURN_EXACT.has(p)) return true;
  for (const base of SAFE_RETURN_BASES) {
    if (p === base) return true;
    if (!p.startsWith(base + '/')) continue;
    const rest = p.slice(base.length + 1);
    if (!rest || rest.length > 120) continue;
    if (base === '/learn') {
      if (/^[a-z0-9-]+$/i.test(rest)) return true;
      if (/^[a-z0-9-]+\/lesson-\d{1,3}$/i.test(rest)) return true;
    } else if (/^[a-z0-9-]+$/i.test(rest)) {
      return true;
    }
  }
  return false;
}

export function safeReturnTo(value, fallback = '/profile') {
  if (typeof value !== 'string') return fallback;
  const raw = value.trim();
  if (!raw || raw.length > 300) return fallback;
  if (raw.charAt(0) !== '/' || raw.startsWith('//')) return fallback;
  if (raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  let u;
  try { u = new URL(raw, 'https://codesquared.pages.dev'); } catch { return fallback; }
  if (u.origin !== 'https://codesquared.pages.dev') return fallback;
  if (!isAllowedReturnPath(u.pathname)) return fallback;
  let pathname = u.pathname;
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '') || '/';
  const out = pathname + u.search;
  return out.length > 300 ? fallback : out;
}

/* ---------------- password hashing (PBKDF2-SHA256 via WebCrypto) ---------------- */

// The Workers WebCrypto implementation caps PBKDF2 at 100,000 iterations.
const PBKDF2_ITERATIONS = 100000;
const LEGACY_PBKDF2_ITERATIONS = 100000;

async function pbkdf2Hex(password, salt, iterations) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password) {
  const salt = randomToken(18);
  const iterations = PBKDF2_ITERATIONS;
  const hex = await pbkdf2Hex(password, salt, iterations);
  return { salt, hash: `pbkdf2-sha256$${iterations}$${hex}` };
}

export async function verifyPassword(password, salt, stored) {
  const encoded = String(stored || '');
  let iterations = LEGACY_PBKDF2_ITERATIONS;
  let expected = encoded;
  if (encoded.startsWith('pbkdf2-sha256$')) {
    const parts = encoded.split('$');
    if (parts.length !== 3) return false;
    iterations = parseInt(parts[1], 10) || 0;
    expected = parts[2];
    if (iterations < 10000 || iterations > 2000000) return false;
  }
  const got = await pbkdf2Hex(password, salt, iterations);
  return constantTimeEqual(got, expected);
}

export function passwordNeedsRehash(stored) {
  const s = String(stored || '');
  if (!s.startsWith('pbkdf2-sha256$')) return true;
  const n = parseInt(s.split('$')[1], 10) || 0;
  return n < PBKDF2_ITERATIONS;
}

export function passwordPolicyError(password, username = '', email = '') {
  const p = String(password || '');
  if (p.length < 10) return 'Password must be at least 10 characters.';
  if (p.length > 200) return 'Password must be 200 characters or fewer.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Password must include at least one letter and one number.';
  const lower = p.toLowerCase();
  const common = ['password12', 'password123', '1234567890', 'qwerty12345', 'admin12345', 'letmein123', 'welcome123', 'changeme123', 'codesquared', 'iloveyou123'];
  if (common.some((c) => lower.includes(c))) return 'That password is too common. Choose a less predictable password.';
  const u = cleanUsername(username);
  if (u.length >= 4 && lower.includes(u)) return 'Password must not contain your username.';
  const local = String(email || '').split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return 'Password must not contain your email name.';
  return '';
}
