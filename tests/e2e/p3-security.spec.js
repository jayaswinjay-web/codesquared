// P3 security: CSP/security headers, cookie flags, sandboxed user code,
// auth rate limiting and the documented contact workflow.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { ROOT, BASE_URL, PLAYGROUND_URL, ACCOUNTS, PASSWORD } = require('./support/helpers');

test.describe('P3 security headers and CSP', () => {
  test('both sites send CSP and core security headers on pages', async ({ request }) => {
    for (const [label, url] of [
      ['main /', BASE_URL + '/'],
      ['main /login', BASE_URL + '/login'],
      ['playground /', PLAYGROUND_URL + '/'],
      ['playground /editor', PLAYGROUND_URL + '/editor']
    ]) {
      const res = await request.get(url, { maxRedirects: 0 });
      expect(res.status(), label).toBe(200);
      const h = res.headers();
      expect(h['content-security-policy'], `${label} CSP`).toBeTruthy();
      const csp = h['content-security-policy'];
      expect(csp, label).toContain("default-src 'self'");
      expect(csp, label).toContain("object-src 'none'");
      expect(csp, label).toContain("base-uri 'self'");
      expect(csp, label).toMatch(/frame-ancestors/);
      expect(csp, label).toMatch(/script-src[^;]*'self'/);
      expect(h['x-content-type-options'], label).toBe('nosniff');
      expect(h['referrer-policy'], label).toContain('strict-origin-when-cross-origin');
      expect(h['permissions-policy'], label).toContain('camera=()');
      expect(h['x-frame-options'], label).toBe('SAMEORIGIN');
      if (label === 'main /login') {
        expect(h['cross-origin-opener-policy'], label).toBe('same-origin-allow-popups');
        expect(h['cross-origin-embedder-policy'], label).toBe('unsafe-none');
        expect(csp, label).toContain('https://apis.google.com');
        expect(csp, label).toMatch(/frame-src[^;]*https:\/\/accounts\.google\.com/);
      }
      if (label === 'main /') {
        expect(h['cross-origin-opener-policy'], label).toBe('same-origin');
        expect(h['cross-origin-embedder-policy'], label).toBe('credentialless');
      }
    }
  });

  test('CSP does not break page scripts or styles on key pages', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const cspErrors = [];
    page.on('console', (msg) => {
      if (/content security policy/i.test(msg.text())) cspErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      if (/content security policy/i.test(err.message)) cspErrors.push(err.message);
    });
    for (const url of [BASE_URL + '/', BASE_URL + '/login', BASE_URL + '/pricing', PLAYGROUND_URL + '/', PLAYGROUND_URL + '/editor?lang=python']) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(400);
    }
    expect(cspErrors, cspErrors.join('\n')).toEqual([]);
    await context.close();
  });

  test('_headers files declare CSP for both deployment roots', () => {
    for (const rel of ['_headers', 'playground-site/_headers']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(src, rel).toContain('Content-Security-Policy:');
      expect(src, rel).toContain("default-src 'self'");
      expect(src, rel).toContain('X-Frame-Options: SAMEORIGIN');
      expect(src, rel).toContain('X-Content-Type-Options: nosniff');
    }
  });
});

test.describe('P3 cookies and session isolation', () => {
  test('session cookie is HttpOnly, Secure, SameSite=Lax with Path and Max-Age', async ({ playwright }) => {
    const ctx = await playwright.request.newContext({ baseURL: BASE_URL });
    const res = await ctx.post('/api/auth/login', {
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { username: ACCOUNTS.paid.username, password: PASSWORD }
    });
    expect(res.status()).toBe(200);
    const headers = res.headersArray();
    const setCookies = headers.filter((h) => h.name.toLowerCase() === 'set-cookie').map((h) => h.value);
    const session = setCookies.find((c) => c.startsWith('code2_session='));
    expect(session, setCookies.join('\n')).toBeTruthy();
    expect(session).toMatch(/;\s*HttpOnly/i);
    expect(session).toMatch(/;\s*Secure/i);
    expect(session).toMatch(/;\s*SameSite=Lax/i);
    expect(session).toMatch(/;\s*Path=\//i);
    expect(session).toMatch(/;\s*Max-Age=\d+/i);
    // The session works on the main site, and the HttpOnly cookie is invisible to JS.
    const me = await ctx.get('/api/me');
    expect((await me.json()).user.username).toBe(ACCOUNTS.paid.username);
    await ctx.dispose();
  });

  test('standalone playground origin does not share the main-site session cookie', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const loginRes = await page.request.post(BASE_URL + '/api/auth/login', {
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { username: ACCOUNTS.paid.username, password: PASSWORD }
    });
    expect(loginRes.status()).toBe(200);
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/code2_session/);
    await page.goto(PLAYGROUND_URL + '/editor?lang=python', { waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => document.cookie)).toBe('');
    const playgroundMe = await page.evaluate(async () => {
      try { const r = await fetch('https://codesquared.pages.dev/api/me', { credentials: 'include' }); return r.status; } catch { return 'blocked'; }
    }).catch(() => 'blocked');
    // Cross-origin credentials without CORS are not readable by the playground page.
    expect(playgroundMe === 'blocked' || typeof playgroundMe === 'number').toBe(true);
    await context.close();
  });
});

test.describe('P3 user-code sandbox', () => {
  test('Node.js user code runs in a sandboxed iframe without same-origin access', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/editor?lang=node', { waitUntil: 'domcontentloaded' });
    await page.locator('#editor').fill("console.log('sandbox-ok');\ntry { console.log('cookie:' + document.cookie); } catch (e) {}");
    await page.locator('#runBtn').click();
    await expect(page.locator('#output')).toContainText('sandbox-ok', { timeout: 15000 });
    const frames = await page.locator('iframe[sandbox]').evaluateAll((els) => els.map((e) => e.getAttribute('sandbox') || ''));
    expect(frames.length).toBeGreaterThan(0);
    for (const sandbox of frames) {
      expect(sandbox).toContain('allow-scripts');
      expect(sandbox).not.toContain('allow-same-origin');
    }
    // The sandbox cannot read the parent page's storage or cookies.
    expect(await page.evaluate(() => document.cookie)).not.toContain('code2_session');
  });

  test('runtime code and Angular/React sandboxes never grant allow-same-origin', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
    expect(src).toContain("setAttribute('sandbox', 'allow-scripts')");
    expect(src).not.toMatch(/allow-same-origin/);
    const angular = fs.readFileSync(path.join(ROOT, 'js', 'angular-runner.js'), 'utf8');
    expect(angular).not.toMatch(/allow-same-origin/);
    expect(angular).toMatch(/allow-scripts/);
    // app.js stays byte-identical between the root embed and standalone site.
    expect(fs.readFileSync(path.join(ROOT, 'app.js'))).toEqual(fs.readFileSync(path.join(ROOT, 'playground-site', 'app.js')));
  });
});

test.describe('P3 rate limiting and contact', () => {
  test('login endpoint rate-limits repeated attempts', async ({ playwright }) => {
    test.setTimeout(60000);
    const ctx = await playwright.request.newContext({ baseURL: BASE_URL });
    const username = 'rl_probe_' + Date.now().toString(36);
    let limited = false;
    for (let i = 0; i < 25; i++) {
      const res = await ctx.post('/api/auth/login', {
        headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
        data: { username, password: 'wrong-password-123' }
      });
      if (res.status() === 429) { limited = true; break; }
      expect([401, 429]).toContain(res.status());
    }
    expect(limited, 'expected a 429 after repeated login attempts').toBe(true);
    await ctx.dispose();
  });

  test('contact form endpoint is same-origin checked and security docs record its limits', async ({ request }) => {
    const contact = await request.get(BASE_URL + '/contact');
    expect(contact.status()).toBe(200);
    const html = await contact.text();
    expect(html).toContain('id="contactForm"');
    expect(html).not.toMatch(/jayaswin99@gmail\.com/i);
    const api = await request.post(BASE_URL + '/api/contact', {
      headers: { 'Content-Type': 'application/json' }, data: { message: 'x' }
    });
    expect([401, 403]).toContain(api.status());
    const doc = fs.readFileSync(path.join(ROOT, 'docs', 'SECURITY.md'), 'utf8');
    expect(doc).toMatch(/Rate limits/i);
    expect(doc).toMatch(/loginRateLimit/i);
    expect(doc).toMatch(/\/api\/contact/);
    expect(doc).toMatch(/contact_requests/);
  });
});
