/* JWT/JWKS verification for Cloudflare Access and generic OIDC SSO. */

import {
  uid, randomToken, base64UrlDecode, cleanUsername, cleanEmail, cleanDisplayName, hashPassword
} from './_utils.js';
import { findInstitutionByEmailDomain, checkSeatAvailable, getSettings, truthy, sqlDate } from './_auth.js';

const JWKS_TTL_MS = 60 * 60 * 1000;
const jwksCache = new Map();
const discoveryCache = new Map();

const ALGS = {
  RS256: { kty: 'RSA', importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyParams: { name: 'RSASSA-PKCS1-v1_5' } },
  RS384: { kty: 'RSA', importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' }, verifyParams: { name: 'RSASSA-PKCS1-v1_5' } },
  RS512: { kty: 'RSA', importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, verifyParams: { name: 'RSASSA-PKCS1-v1_5' } },
  ES256: { kty: 'EC', importParams: { name: 'ECDSA', hash: 'SHA-256' }, verifyParams: { name: 'ECDSA', hash: 'SHA-256' } },
  ES384: { kty: 'EC', importParams: { name: 'ECDSA', hash: 'SHA-384' }, verifyParams: { name: 'ECDSA', hash: 'SHA-384' } }
};

function decodeJwtPart(part) {
  const bytes = base64UrlDecode(part);
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function decodeJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed token.');
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  return { header, payload, signingInput: parts[0] + '.' + parts[1], signature: base64UrlDecode(parts[2]) };
}

async function fetchJwks(uri, force = false) {
  const now = Date.now();
  const cached = jwksCache.get(uri);
  if (!force && cached && now - cached.fetchedAt < JWKS_TTL_MS) return cached.keys;
  const res = await fetch(uri, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error('Could not load signing keys (' + res.status + ').');
  const data = await res.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (!keys.length) throw new Error('Signing key set is empty.');
  jwksCache.set(uri, { keys, fetchedAt: now });
  return keys;
}

export async function verifyWithJwks(token, opts) {
  const { header, payload, signingInput, signature } = decodeJwt(token);
  const alg = String(header.alg || '');
  const spec = ALGS[alg];
  const allowed = opts.allowedAlgs || ['RS256', 'ES256'];
  if (!spec || !allowed.includes(alg)) throw new Error('Unsupported token signing algorithm.');
  let keys = await fetchJwks(opts.jwksUri);
  const pick = (list) => list.filter((k) => {
    if (!k || k.kty !== spec.kty) return false;
    if (k.use && k.use !== 'sig') return false;
    if (header.kid && k.kid !== header.kid) return false;
    return true;
  });
  let candidates = pick(keys);
  if (!candidates.length) {
    keys = await fetchJwks(opts.jwksUri, true);
    candidates = pick(keys);
  }
  if (!candidates.length) throw new Error('No matching signing key found.');

  const data = new TextEncoder().encode(signingInput);
  let verified = false;
  for (const jwk of candidates) {
    try {
      const material = spec.kty === 'RSA'
        ? { kty: 'RSA', n: jwk.n, e: jwk.e, ext: true }
        : { kty: 'EC', crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true };
      const key = await crypto.subtle.importKey('jwk', material, spec.importParams, false, ['verify']);
      verified = await crypto.subtle.verify(spec.verifyParams, key, signature, data);
      if (verified) break;
    } catch (_) { /* try next key */ }
  }
  if (!verified) throw new Error('Token signature is invalid.');

  const now = Math.floor(Date.now() / 1000);
  const skew = opts.clockSkewSeconds ?? 60;
  const norm = (s) => String(s || '').replace(/\/+$/, '');
  if (!payload.iss || norm(payload.iss) !== norm(opts.issuer)) throw new Error('Token issuer mismatch.');
  const aud = payload.aud;
  const audOk = Array.isArray(aud) ? aud.map(String).includes(String(opts.audience)) : String(aud || '') === String(opts.audience);
  if (!audOk) throw new Error('Token audience mismatch.');
  if (typeof payload.exp !== 'number' || now >= payload.exp + skew) throw new Error('Token is expired.');
  if (typeof payload.nbf === 'number' && payload.nbf > now + skew) throw new Error('Token is not valid yet.');
  if (opts.nonce && String(payload.nonce || '') !== String(opts.nonce)) throw new Error('Token nonce mismatch.');
  if (!payload.sub && !opts.allowMissingSub) throw new Error('Token is missing a subject.');
  return payload;
}

/* ---------------- Cloudflare Access ---------------- */

export function getCloudflareAccessConfig(env) {
  const raw = String(env.CF_ACCESS_TEAM_DOMAIN || '').trim();
  const aud = String(env.CF_ACCESS_AUD || '').trim();
  if (!raw || !aud) return null;
  let team = raw.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!team.includes('.')) team += '.cloudflareaccess.com';
  const issuer = 'https://' + team;
  return { teamDomain: issuer, aud, jwksUri: issuer + '/cdn-cgi/access/certs' };
}

export async function verifyCloudflareAccessToken(env, token) {
  const cfg = getCloudflareAccessConfig(env);
  if (!cfg) throw new Error('Cloudflare Access SSO is not configured.');
  return verifyWithJwks(token, {
    jwksUri: cfg.jwksUri,
    issuer: cfg.teamDomain,
    audience: cfg.aud,
    allowedAlgs: ['RS256', 'RS384', 'RS512', 'ES256'],
    allowMissingSub: true
  });
}

/* ---------------- Generic OIDC ---------------- */

export function getOidcConfig(env) {
  const issuer = String(env.OIDC_ISSUER || '').trim().replace(/\/+$/, '');
  const clientId = String(env.OIDC_CLIENT_ID || '').trim();
  const clientSecret = String(env.OIDC_CLIENT_SECRET || '').trim();
  if (!issuer || !clientId || !clientSecret) return null;
  return {
    issuer,
    clientId,
    clientSecret,
    name: String(env.OIDC_NAME || 'Enterprise SSO').trim().slice(0, 50) || 'Enterprise SSO',
    scopes: String(env.OIDC_SCOPES || 'openid email profile').trim()
  };
}

export async function getOidcDiscovery(issuer) {
  const now = Date.now();
  const cached = discoveryCache.get(issuer);
  if (cached && now - cached.fetchedAt < JWKS_TTL_MS) return cached.doc;
  const res = await fetch(issuer + '/.well-known/openid-configuration', { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error('OIDC discovery failed (' + res.status + ').');
  const doc = await res.json();
  if (!doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri) throw new Error('OIDC discovery document is incomplete.');
  discoveryCache.set(issuer, { doc, fetchedAt: now });
  return doc;
}

export function ssoStatus(env) {
  const cf = getCloudflareAccessConfig(env);
  const oidc = getOidcConfig(env);
  const firebase = getFirebaseConfig(env);
  return {
    providers: [
      { id: 'cloudflare_access', label: 'Cloudflare Access', configured: !!cf, start: '/api/auth/sso/cloudflare', detail: cf ? cf.teamDomain : 'Set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD' },
      { id: 'oidc', label: oidc?.name || 'Enterprise SSO (OIDC)', configured: !!oidc, start: '/api/auth/sso/oidc/start', detail: oidc ? oidc.issuer : 'Set OIDC_ISSUER, OIDC_CLIENT_ID and OIDC_CLIENT_SECRET' },
      { id: 'firebase', label: 'Google (Firebase)', configured: !!firebase, start: '/api/auth/firebase/token', detail: firebase ? firebase.projectId : 'Set FIREBASE_PROJECT_ID and FIREBASE_API_KEY' }
    ]
  };
}


/* ---------------- Firebase Auth ---------------- */

const FIREBASE_JWKS_URI = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIREBASE_X509_URI = 'https://www.googleapis.com/service_accounts/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let firebaseKeysCache = null;
let firebaseKeysFetchedAt = 0;
const FIREBASE_KEYS_TTL_MS = 60 * 60 * 1000;

function firebaseJwkToRsa(jwk) {
  return { kty: 'RSA', n: jwk.n, e: jwk.e, ext: true };
}

async function importX509Key(certPem) {
  const body = String(certPem)
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');
  const der = base64UrlDecode(body.replace(/\+/g, '-').replace(/\//g, '_'));
  return crypto.subtle.importKey('pkix', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}

async function loadFirebaseKeys(force = false) {
  const now = Date.now();
  if (!force && firebaseKeysCache && now - firebaseKeysFetchedAt < FIREBASE_KEYS_TTL_MS) return firebaseKeysCache;
  const res = await fetch(FIREBASE_JWKS_URI, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error('Could not load Firebase signing keys (' + res.status + ').');
  const data = await res.json();
  const keys = new Map();
  if (Array.isArray(data?.keys)) {
    for (const jwk of data.keys) if (jwk && jwk.kid) keys.set(String(jwk.kid), { kind: 'jwk', jwk });
  } else if (data && typeof data === 'object') {
    // Endpoint returned x509 certificates keyed by kid.
    for (const kid of Object.keys(data)) keys.set(String(kid), { kind: 'x509', cert: data[kid] });
  }
  if (!keys.size) throw new Error('Firebase signing key set is empty.');
  firebaseKeysCache = keys;
  firebaseKeysFetchedAt = now;
  return keys;
}

async function fetchX509Keys() {
  const res = await fetch(FIREBASE_X509_URI, { headers: { accept: 'application/json, text/plain' } });
  if (!res.ok) throw new Error('Could not load Firebase certificates (' + res.status + ').');
  const data = await res.json();
  const keys = new Map();
  if (data && typeof data === 'object') {
    for (const kid of Object.keys(data)) keys.set(String(kid), { kind: 'x509', cert: data[kid] });
  }
  if (!keys.size) throw new Error('Firebase certificate set is empty.');
  return keys;
}

export function getFirebaseConfig(env) {
  const projectId = String(env.FIREBASE_PROJECT_ID || '').trim();
  const apiKey = String(env.FIREBASE_API_KEY || '').trim();
  const authDomain = String(env.FIREBASE_AUTH_DOMAIN || '').trim() || (projectId ? projectId + '.firebaseapp.com' : '');
  if (!projectId || !apiKey) return null;
  return { projectId, apiKey, authDomain, issuer: 'https://securetoken.google.com/' + projectId };
}

/** Verify a Firebase Auth ID token and return its claims. */
export async function verifyFirebaseIdToken(env, token) {
  const cfg = getFirebaseConfig(env);
  if (!cfg) throw new Error('Firebase authentication is not configured.');
  const { header, payload, signingInput, signature } = decodeJwt(token);
  if (String(header.alg || '') !== 'RS256') throw new Error('Unsupported token signing algorithm.');
  const kid = String(header.kid || '');
  if (!kid) throw new Error('Token is missing a key id.');
  let entry = (await loadFirebaseKeys()).get(kid);
  if (!entry) entry = (await fetchX509Keys()).get(kid);
  if (!entry) throw new Error('No matching Firebase signing key found.');
  const key = entry.kind === 'jwk'
    ? await crypto.subtle.importKey('jwk', firebaseJwkToRsa(entry.jwk), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    : await importX509Key(entry.cert);
  const data = new TextEncoder().encode(signingInput);
  const ok = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, signature, data);
  if (!ok) throw new Error('Token signature is invalid.');
  const now = Math.floor(Date.now() / 1000);
  const skew = 60;
  const norm = (s) => String(s || '').replace(/\/+$/, '');
  if (!payload.iss || norm(payload.iss) !== norm(cfg.issuer)) throw new Error('Token issuer mismatch.');
  if (String(payload.aud || '') !== cfg.projectId) throw new Error('Token audience mismatch.');
  if (typeof payload.exp !== 'number' || now >= payload.exp + skew) throw new Error('Token is expired.');
  if (typeof payload.iat !== 'number' || payload.iat > now + skew) throw new Error('Token was issued in the future.');
  if (typeof payload.auth_time !== 'number' || Number(payload.auth_time) > now + skew) throw new Error('Token has an invalid sign-in time.');
  if (!payload.sub) throw new Error('Token is missing a subject.');
  return payload;
}

/**
 * Convert verified Firebase claims into an internal SSO profile.
 */
export function firebaseProfile(claims) {
  const provider = String(claims.firebase?.sign_in_provider || 'password');
  const sub = String(claims.sub || '');
  return {
    provider: 'firebase',
    subject: sub,
    email: claims.email || '',
    emailVerified: claims.email_verified === true,
    name: claims.name || claims.email || '',
    signInProvider: provider
  };
}

/* ---------------- user provisioning ---------------- */

async function uniqueUsername(env, email) {
  let base = cleanUsername(String(email || '').split('@')[0]).slice(0, 18) || 'user';
  if (base.length < 3) base = ('user' + base).slice(0, 20);
  let candidate = base;
  for (let i = 0; i < 50; i++) {
    const exists = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(candidate).first();
    if (!exists) return candidate;
    candidate = (base + Math.floor(10 + Math.random() * 990)).slice(0, 24);
  }
  return (base + Date.now().toString(36)).slice(0, 24);
}

/**
 * Find or create a local user for a verified SSO identity.
 * Returns { user, created, linked, joinedInstitution }.
 */
export async function provisionSsoUser(env, profile) {
  const provider = String(profile.provider || '').trim().toLowerCase().slice(0, 40);
  const subject = String(profile.subject || '').trim().slice(0, 255);
  const email = cleanEmail(profile.email);
  const name = cleanDisplayName(profile.name, email ? email.split('@')[0] : 'SSO user');
  if (!provider || !subject) throw new Error('SSO response did not include a subject.');
  if (!email) throw new Error('SSO response did not include an email address.');

  let identity = await env.DB.prepare('SELECT * FROM user_identities WHERE provider = ? AND subject = ?').bind(provider, subject).first();
  let userRow = null;
  let linked = false;
  let created = false;

  if (identity) {
    userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(identity.user_id).first();
    if (!userRow) {
      await env.DB.prepare('DELETE FROM user_identities WHERE id = ?').bind(identity.id).run();
      identity = null;
    }
  }

  if (!userRow) {
    userRow = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (userRow) {
      // Never link an SSO identity to an existing account on an unverified email.
      if (profile.emailVerified === false) {
        const err = new Error('Your SSO provider did not verify this email address, so it cannot be linked to an existing account. Verify the email with your provider or sign in with your password.');
        err.status = 403;
        throw err;
      }
      linked = true;
    }
  }

  if (userRow && userRow.status !== 'active') {
    const err = new Error('This account has been disabled. Contact your administrator.');
    err.status = 403;
    throw err;
  }

  if (!userRow) {
    const id = uid();
    const username = await uniqueUsername(env, email);
    const { salt, hash } = await hashPassword(randomToken(32));
    const role = 'student';
    await env.DB.prepare(
      `INSERT INTO users (id, username, display_name, email, password_salt, password_hash, role, status, password_updated_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`
    ).bind(id, username, name, email, salt, hash, role).run();
    await env.DB.prepare('INSERT INTO profiles (user_id, bio) VALUES (?, ?)').bind(id, '').run();
    await env.DB.prepare('INSERT INTO progress (user_id) VALUES (?)').bind(id).run();
    userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    created = true;
  }

  if (identity) {
    await env.DB.prepare("UPDATE user_identities SET email = ?, last_login_at = datetime('now') WHERE id = ?").bind(email, identity.id).run();
  } else {
    try {
      await env.DB.prepare(
        'INSERT INTO user_identities (id, user_id, provider, subject, email, last_login_at) VALUES (?,?,?,?,?,datetime(\'now\'))'
      ).bind(uid(), userRow.id, provider, subject, email).run();
      linked = true;
    } catch (_) {
      // A user may already have this provider linked under another subject.
      await env.DB.prepare("UPDATE user_identities SET subject = ?, email = ?, last_login_at = datetime('now') WHERE user_id = ? AND provider = ?")
        .bind(subject, email, userRow.id, provider).run();
    }
  }

  let joinedInstitution = false;
  if (!userRow.institution_id && userRow.role === 'student' && profile.emailVerified !== false) {
    const settings = await getSettings(env);
    if (truthy(settings.allow_domain_autojoin)) {
      const inst = await findInstitutionByEmailDomain(env, email);
      if (inst) {
        const seat = await checkSeatAvailable(env, inst);
        if (seat.ok) {
          await env.DB.prepare("UPDATE users SET institution_id = ?, role = 'student', updated_at = datetime('now') WHERE id = ?")
            .bind(inst.id, userRow.id).run();
          joinedInstitution = true;
          userRow.institution_id = inst.id;
        }
      }
    }
  }

  await env.DB.prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").bind(userRow.id).run();
  if (userRow.email !== email && !userRow.email) {
    await env.DB.prepare('UPDATE users SET email = ? WHERE id = ?').bind(email, userRow.id).run();
    userRow.email = email;
  }

  return {
    user: {
      id: userRow.id, username: userRow.username, displayName: userRow.display_name, email,
      role: userRow.role, institutionId: userRow.institution_id || null
    },
    created, linked, joinedInstitution
  };
}

export { sqlDate };
