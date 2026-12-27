// P1 B4/B7: auth route gating for guests and open-redirect allow-list.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { ROOT, BASE_URL, ACCOUNTS, PASSWORD, login, logout } = require('./support/helpers');

const GATED_PAGES = [
  '/profile', '/account', '/admin', '/institution', '/dashboard',
  '/student', '/subscription', '/batches', '/awards', '/certificate'
];

test.describe('P1 B4: guest auth-route redirects', () => {
  test('guests are redirected to login with next set to the requested path and query', async ({ request }) => {
    const checks = [
      ...GATED_PAGES.map((p) => [p, p]),
      ['/profile.html', '/profile.html'],
      ['/profile/', '/profile/'],
      ['/profile?invite=abc123', '/profile?invite=abc123'],
      ['/learn', '/learn'],
      ['/learn/python-basics', '/learn/python-basics'],
      ['/learn/python-basics/lesson-1', '/learn/python-basics/lesson-1'],
      ['/practice', '/practice'],
      ['/practice/p001', '/practice/p001'],
      ['/problem?id=p001', '/problem?id=p001']
    ];
    for (const [input, next] of checks) {
      const res = await request.get(BASE_URL + input, { maxRedirects: 0 });
      expect(res.status(), `${input} status`).toBe(302);
      const loc = res.headers()['location'] || '';
      const parsed = new URL(loc, BASE_URL);
      expect(parsed.pathname + parsed.search, `${input} location`).toBe('/login?next=' + encodeURIComponent(next));
    }
  });

  test('public pages, auth pages and static assets stay reachable for guests', async ({ request }) => {
    for (const p of ['/', '/login', '/register', '/verify', '/pricing', '/about', '/privacy', '/terms', '/contact',
      '/leaderboard', '/compete', '/contests', '/interview', '/challenges', '/games', '/community',
      '/data/plans.json', '/data/languages.json', '/js/login.js', '/css/site.css', '/sitemap.xml', '/robots.txt']) {
      const res = await request.get(BASE_URL + p, { maxRedirects: 0 });
      expect(res.status(), `${p} status`).toBe(200);
    }
  });

  test('signed-in learners keep access to their pages and protected routes', async ({ page }) => {
    await login(page, 'paid');
    for (const p of ['/profile', '/account', '/dashboard', '/student', '/subscription', '/certificate', '/practice', '/learn']) {
      const res = await page.request.get(BASE_URL + p, { maxRedirects: 0 });
      expect(res.status(), `${p} for signed-in student`).toBe(200);
    }
    await logout(page);
    const res = await page.request.get(BASE_URL + '/profile', { maxRedirects: 0 });
    expect(res.status()).toBe(302);
  });

  test('role-restricted page shells are not served to signed-in learners without the role', async ({ page }) => {
    await login(page, 'paid');
    const admin = await page.request.get(BASE_URL + '/admin', { maxRedirects: 0 });
    expect(admin.status()).toBe(302);
    expect(new URL(admin.headers()['location'], BASE_URL).pathname).toBe('/profile');
    await logout(page);
  });
});

test.describe('P1 B7: redirect validation allow-list', () => {
  test('server safeReturnTo accepts only same-site allow-listed paths', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'functions', 'api', '_utils.js'), 'utf8');
    const mod = await import('data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64'));
    const { safeReturnTo } = mod;
    const accepted = [
      ['/profile', '/profile'],
      ['/admin?institutionId=e2e-inst', '/admin?institutionId=e2e-inst'],
      ['/learn/python-basics/lesson-1', '/learn/python-basics/lesson-1'],
      ['/learn/c/lesson-3?x=1', '/learn/c/lesson-3?x=1'],
      ['/practice/p001?lang=python', '/practice/p001?lang=python'],
      ['/leaderboard', '/leaderboard'],
      ['/', '/'],
      ['/pricing#institutions', '/pricing']
    ];
    for (const [input, expected] of accepted) {
      expect(safeReturnTo(input), `accepted ${input}`).toBe(expected);
    }
    const rejected = [
      'https://evil.example/profile',
      'http://evil.example',
      '//evil.example/profile',
      '///evil.example',
      '/\\evil.example',
      '\\\\evil.example',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '/login',
      '/login?next=/profile',
      '/api/admin/users',
      '/api/profile',
      '/data/lessons.json',
      '/adminx',
      '/profile-evil',
      '/learnx/abc',
      '/profile\nX-Injected: 1',
      '/profile\r\nSet-Cookie: x=1',
      '/%2f%2fevil.example',
      '/%5cevil.example',
      '/profile\u0000',
      '/learn/../../api/admin/users',
      '/' + 'a'.repeat(400),
      '',
      null,
      undefined,
      123
    ];
    for (const input of rejected) {
      expect(safeReturnTo(input, '/profile'), `rejected ${String(input).slice(0, 50)}`).toBe('/profile');
    }
    expect(safeReturnTo(undefined)).toBe('/profile');
    expect(safeReturnTo('https://evil.example', '/leaderboard')).toBe('/leaderboard');
  });

  test('login page ignores unsafe next values and honours safe same-site paths', async ({ page }) => {
    test.setTimeout(60000);
    // Unsafe external URL falls back to /profile.
    await page.goto(BASE_URL + '/login?next=' + encodeURIComponent('https://evil.example/steal'), { waitUntil: 'domcontentloaded' });
    await page.locator('#username').fill(ACCOUNTS.paid.username);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await page.waitForURL((u) => u.pathname !== '/login');
    expect(new URL(page.url()).origin).toBe(BASE_URL);
    expect(new URL(page.url()).pathname).toBe('/profile');
    await logout(page);

    // Protocol-relative next is also rejected.
    await page.goto(BASE_URL + '/login?next=' + encodeURIComponent('//evil.example/x'), { waitUntil: 'domcontentloaded' });
    await page.locator('#username').fill(ACCOUNTS.paid.username);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await page.waitForURL((u) => u.pathname !== '/login');
    expect(new URL(page.url()).origin).toBe(BASE_URL);
    expect(new URL(page.url()).pathname).toBe('/profile');
    await logout(page);

    // Safe allow-listed path with query is kept.
    await page.goto(BASE_URL + '/login?next=' + encodeURIComponent('/practice/p001?lang=python'), { waitUntil: 'domcontentloaded' });
    await page.locator('#username').fill(ACCOUNTS.paid.username);
    await page.locator('#password').fill(PASSWORD);
    await page.locator('#submitBtn').click();
    await page.waitForURL((u) => u.pathname !== '/login');
    const final = new URL(page.url());
    expect(final.origin).toBe(BASE_URL);
    expect(final.pathname).toBe('/practice/p001');
    expect(final.searchParams.get('lang')).toBe('python');
  });
});
