/* Root middleware: require a server-side session for account and dashboard
 * pages that do not have their own folder middleware. Public pages, assets,
 * APIs and the auth pages pass straight through so they stay fast.
 * Lesson, practice, problem and protected data routes keep their dedicated
 * middlewares under functions/learn, functions/practice, functions/problem and
 * functions/data. */
import { getSessionUser } from './api/_auth.js';

const GATED_PAGES = new Set([
  '/profile', '/account', '/admin', '/institution', '/dashboard', '/student',
  '/subscription', '/batches', '/awards', '/certificate', '/student-verification',
  '/learn', '/practice', '/problem', '/assessments'
]);
const ADMIN_PAGES = new Set(['/admin']);
// Firebase Auth's Google popup needs opener access during sign-in, and its
// cross-origin auth iframe must not run under COEP credentialless.
const AUTH_POPUP_PAGES = new Set(['/login', '/register']);

// Repository-only paths must never be served, even if a future deploy ever
// includes them or an older deployment cached them at the edge. Answer these
// before static assets are consulted.
const REPO_ONLY_FILES = new Set([
  '/readme.md', '/changelog.md', '/contributors.md',
  '/package.json', '/package-lock.json', '/wrangler.toml',
  '/playwright.config.js', '/serve.py', '/firebase-debug.log',
  '/probe-worker.js', '/.assetsignore', '/.gitignore', '/.npmrc'
]);
const REPO_ONLY_DIRS = [
  '/tests', '/docs', '/tools', '/migrations', '/functions',
  '/playground-site', '/test-results', '/node_modules', '/.git', '/.wrangler'
];

function isRepoOnlyPath(pathname) {
  let p = String(pathname || '/').toLowerCase();
  if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
  if (REPO_ONLY_FILES.has(p)) return true;
  return REPO_ONLY_DIRS.some((dir) => p === dir || p.startsWith(dir + '/'));
}

function normalizePagePath(pathname) {
  let p = String(pathname || '/');
  if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
  if (p.endsWith('.html')) p = p.slice(0, -5) || '/';
  if (p === '/index') p = '/';
  return p;
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const page = normalizePagePath(url.pathname);
  if (isRepoOnlyPath(url.pathname)) {
    return new Response('Not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    });
  }
  if (AUTH_POPUP_PAGES.has(page)) {
    const res = await next();
    const headers = new Headers(res.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    headers.set('Cross-Origin-Embedder-Policy', 'unsafe-none');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }
  if (!GATED_PAGES.has(page)) return next();

  const user = await getSessionUser(env, request);
  if (!user) {
    const nextPath = url.pathname + url.search;
    return Response.redirect(new URL('/login?next=' + encodeURIComponent(nextPath), url.origin), 302);
  }
  if (ADMIN_PAGES.has(page) && user.role !== 'superadmin' && user.role !== 'org_admin') {
    return Response.redirect(new URL('/profile', url.origin), 302);
  }
  return next();
}
