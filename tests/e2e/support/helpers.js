// Shared Playwright helpers: URLs, seeded accounts, auth, and link mapping.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const MAIN_PORT = Number(process.env.E2E_MAIN_PORT || 8788);
const PLAYGROUND_PORT = Number(process.env.E2E_PLAYGROUND_PORT || 8789);
const BASE_URL = (process.env.E2E_BASE_URL || `http://127.0.0.1:${MAIN_PORT}`).replace(/\/+$/, '');
const PLAYGROUND_URL = (process.env.E2E_PLAYGROUND_URL || `http://127.0.0.1:${PLAYGROUND_PORT}`).replace(/\/+$/, '');
const PROD_MAIN = 'https://codesquared.pages.dev';
const PROD_PLAYGROUND = 'https://playgroundofcodesquared.pages.dev';

const PASSWORD = 'E2ePass123!';
const ACCOUNTS = {
  superadmin: { username: 'e2e_admin', email: 'admin@e2e.test' },
  free: { username: 'e2e_free', email: 'free@e2e.test' },
  india: { username: 'e2e_india', email: 'india@e2e.test' },
  orgAdmin: { username: 'e2e_orgadmin', email: 'orgadmin@e2e.edu' },
  teacher: { username: 'e2e_teacher', email: 'teacher@e2e.edu' },
  student: { username: 'e2e_student', email: 'student@e2e.edu' },
  student2: { username: 'e2e_student2', email: 'student2@e2e.edu' },
  otherOrgAdmin: { username: 'e2e_other_admin', email: 'admin@other.edu' },
  otherTeacher: { username: 'e2e_other_teacher', email: 'teacher@other.edu' },
  otherStudent: { username: 'e2e_other_student', email: 'student@other.edu' },
  entOrgAdmin: { username: 'e2e_ent_admin', email: 'admin@e2e-ent.test' },
  entTeacher: { username: 'e2e_ent_teacher', email: 'teacher@e2e-ent.test' },
  entStudent: { username: 'e2e_ent_student', email: 'student@e2e-ent.test' },
  paid: { username: 'e2e_paid', email: 'paid@e2e.test' },
  hidden: { username: 'e2e_hidden', email: 'hidden@e2e.test' },
  minor: { username: 'e2e_minor', email: 'minor@e2e.test' },
  privacy: { username: 'e2e_privacy', email: 'privacy@e2e.test' },
  delTeacherA: { username: 'e2e_del_teacher_a', email: 'delteacher_a@e2e.edu' },
  delTeacherB: { username: 'e2e_del_teacher_b', email: 'delteacher_b@e2e.edu' },
  delUiTeacher: { username: 'e2e_del_ui_teacher', email: 'delui@e2e.edu' },
  delSimple: { username: 'e2e_del_simple', email: 'delsimple@e2e.test' }
};

async function login(page, accountKey, password = PASSWORD) {
  const account = typeof accountKey === 'string' ? ACCOUNTS[accountKey] : accountKey;
  if (!account) throw new Error('Unknown E2E account: ' + accountKey);
  const res = await page.request.post(BASE_URL + '/api/auth/login', {
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
    data: { username: account.username, password }
  });
  if (!res.ok()) {
    throw new Error(`Login failed for ${account.username}: HTTP ${res.status()} ${await res.text()}`);
  }
  const data = await res.json();
  return { ...account, password, user: data.user, csrfToken: data.csrfToken };
}

async function logout(page) {
  try {
    const me = await page.request.get(BASE_URL + '/api/me');
    const csrf = me.ok() ? (await me.json()).csrfToken : '';
    await page.request.post(BASE_URL + '/api/auth/logout', {
      headers: {
        Origin: BASE_URL,
        'Content-Type': 'application/json',
        ...(csrf ? { 'X-CSRF-Token': csrf } : {})
      },
      data: {}
    });
  } catch { /* ignore */ }
  await page.context().clearCookies();
}

async function apiLogin(request, accountKey, password = PASSWORD) {
  const account = typeof accountKey === 'string' ? ACCOUNTS[accountKey] : accountKey;
  const res = await request.post(BASE_URL + '/api/auth/login', {
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
    data: { username: account.username, password }
  });
  if (!res.ok()) throw new Error(`API login failed for ${account.username}: HTTP ${res.status()}`);
  return res.json();
}

/* Call an authenticated JSON API with the session cookie of `page`/context.
 * Unsafe methods need both the same-origin Origin header and the session CSRF token. */
function apiCall(page, method, path, opts = {}) {
  const headers = { Origin: BASE_URL, ...(opts.headers || {}) };
  if (opts.csrf) headers['X-CSRF-Token'] = opts.csrf;
  return page.request.fetch(BASE_URL + path, {
    method,
    headers,
    data: opts.data,
    maxRedirects: 0
  });
}

function toLocalUrl(href, base = BASE_URL) {
  if (!href) return href;
  let value = String(href);
  if (value.startsWith(PROD_PLAYGROUND)) value = PLAYGROUND_URL + value.slice(PROD_PLAYGROUND.length);
  else if (value.startsWith(PROD_MAIN)) value = BASE_URL + value.slice(PROD_MAIN.length);
  else if (value.startsWith('//playgroundofcodesquared.pages.dev')) value = PLAYGROUND_URL + value.slice('//playgroundofcodesquared.pages.dev'.length);
  else if (value.startsWith('//codesquared.pages.dev')) value = BASE_URL + value.slice('//codesquared.pages.dev'.length);
  try {
    return new URL(value, base).toString();
  } catch {
    return value;
  }
}

/* Languages the playground supports, with expected filename and tab label.
 * Kept in sync with js/compiler-protocol.js / app.js LANGS keys. */
const SUPPORTED_LANGS = [
  'jts', 'python', 'c', 'cpp', 'java', 'csharp', 'node', 'react', 'go',
  'rust', 'typescript', 'php', 'kotlin', 'r', 'scala', 'sql', 'oracle', 'angular', 'pypy'
];

/* Capture all links (including generated iframes) in an HTML document without
 * a browser by parsing static files, used for cross-site link audits. */
function walkHtmlFiles(dir, options = {}) {
  const out = [];
  const skip = new Set(['node_modules', '.git', '.wrangler', 'vendor', 'report', 'test-results']);
  function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.html')) out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
    }
  }
  walk(dir);
  return out;
}

module.exports = {
  ROOT,
  BASE_URL,
  PLAYGROUND_URL,
  PROD_MAIN,
  PROD_PLAYGROUND,
  PASSWORD,
  ACCOUNTS,
  SUPPORTED_LANGS,
  login,
  logout,
  apiLogin,
  apiCall,
  toLocalUrl,
  walkHtmlFiles
};
