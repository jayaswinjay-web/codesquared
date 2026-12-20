// P4/A4 follow-up: server-backed contact form, plan prefill, validation,
// spam/rate-limit controls, admin message inbox, role checks and Gmail removal.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { ROOT, BASE_URL, login, logout, apiLogin } = require('./support/helpers');

const PASSWORD = 'E2ePass123!';

async function postContact(request, data, ip = 'contact-test-' + Date.now()) {
  return request.post(BASE_URL + '/api/contact', {
    headers: {
      Origin: BASE_URL,
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
      'X-Forwarded-For': ip
    },
    data
  });
}

function validPayload(overrides = {}) {
  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return {
    name: 'Contact Tester',
    email: `e2e-contact-${stamp}@e2e.test`,
    role: 'student',
    plan: 'student_india',
    institutionSize: 'Test College, 500 students',
    message: `Hello from the contact test ${stamp}. Please review this request.`,
    website: '',
    ...overrides
  };
}

test.describe('P4 contact form: page and prefill', () => {
  test('contact page shows the form and exposes no personal Gmail address anywhere', async ({ page }) => {
    await page.goto(BASE_URL + '/contact', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#contactName')).toBeVisible();
    await expect(page.locator('#contactEmail')).toBeVisible();
    await expect(page.locator('#contactRole')).toBeVisible();
    await expect(page.locator('#contactPlan')).toBeVisible();
    await expect(page.locator('#contactInstitution')).toBeVisible();
    await expect(page.locator('#contactMessage')).toBeVisible();
    await expect(page.locator('#contactSubmitBtn')).toBeVisible();
    const body = await page.locator('body').innerText();
    expect(body).toMatch(/does not send automatic email/i);
    expect(body).toMatch(/timezone/i);
    expect(body).not.toContain('jayaswin99@gmail.com');
    expect(await page.locator('a[href^="mailto:jayaswin99"]').count()).toBe(0);

    const htmlFiles = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'));
    for (const file of htmlFiles) {
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
      expect(src, `${file} exposes personal Gmail`).not.toMatch(/jayaswin99@gmail\.com/i);
    }
  });

  test('?plan= prefills the plan selector safely', async ({ page }) => {
    const checks = [
      ['student_india', 'student_india'],
      ['single_user', 'single_user'],
      ['institution_100', 'institution_100'],
      ['institution_300', 'institution_300'],
      ['enterprise', 'enterprise'],
      ['institution', 'institution_100'],
      ['not-a-plan', 'general']
    ];
    for (const [param, expected] of checks) {
      await page.goto(BASE_URL + '/contact?plan=' + encodeURIComponent(param), { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#contactPlan')).toHaveValue(expected);
    }
  });
});

test.describe('P4 contact form: validation, persistence and admin inbox', () => {
  test('client validation blocks empty/invalid input and a valid submission is stored for admins', async ({ page }) => {
    await page.goto(BASE_URL + '/contact?plan=student_india', { waitUntil: 'domcontentloaded' });
    await page.locator('#contactSubmitBtn').click();
    await expect(page.locator('#contactMsg')).toContainText(/Enter your name/i);

    await page.locator('#contactName').fill('E2E Contact UI');
    await page.locator('#contactEmail').fill('not-an-email');
    await page.locator('#contactRole').selectOption('student');
    await page.locator('#contactMessage').fill('This is a long enough message for the contact form.');
    await page.locator('#contactSubmitBtn').click();
    await expect(page.locator('#contactMsg')).toContainText(/valid email/i);

    const stamp = Date.now().toString(36);
    const email = `e2e-contact-ui-${stamp}@e2e.test`;
    const message = `UI contact message ${stamp}: please help with the Student India plan.`;
    await page.locator('#contactEmail').fill(email);
    await page.locator('#contactInstitution').fill('E2E College, 250 students');
    await page.locator('#contactMessage').fill(message);
    await page.locator('#contactSubmitBtn').click();
    await expect(page.locator('#contactMsg')).toContainText(/Message received/i);
    await expect(page.locator('#contactPlan')).toHaveValue('general');

    await login(page, 'superadmin');
    const res = await page.request.get(BASE_URL + '/api/admin/contact-requests');
    expect(res.status()).toBe(200);
    const body = await res.json();
    const stored = body.requests.find((r) => r.email === email);
    expect(stored, 'stored contact request').toBeTruthy();
    expect(stored.name).toBe('E2E Contact UI');
    expect(stored.role).toBe('student');
    expect(stored.plan).toBe('student_india');
    expect(stored.institutionSize).toBe('E2E College, 250 students');
    expect(stored.message).toBe(message);
    expect(stored.status).toBe('new');
    await logout(page);
  });

  test('admin Messages tab lists contact messages and updates status', async ({ page }) => {
    const payload = validPayload({ name: 'Admin Inbox Tester', plan: 'enterprise', institutionSize: 'Acme Academy' });
    const created = await postContact(page.request, payload);
    expect(created.status()).toBe(201);
    const createdBody = await created.json();
    const id = createdBody.request.id;
    expect(id).toBeTruthy();

    await login(page, 'superadmin');
    await page.goto(BASE_URL + '/admin#messages', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#tabTitle')).toHaveText('Contact messages');
    const card = page.locator('#msgList .plan-request-card', { hasText: payload.email });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('Admin Inbox Tester');
    await expect(card).toContainText(payload.message);
    await expect(card).toContainText('Enterprise');
    await expect(card).toContainText('Acme Academy');
    await card.locator('button[data-msg-action="archived"]').click();
    await expect(page.locator('#msgList .plan-request-card', { hasText: payload.email })).toContainText(/archived/i);
    const check = await page.request.get(BASE_URL + '/api/admin/contact-requests?status=archived');
    const archived = (await check.json()).requests.find((r) => r.id === id);
    expect(archived).toBeTruthy();
    expect(archived.status).toBe('archived');
    await logout(page);
  });

  test('honeypot submissions are silently dropped', async ({ page, request }) => {
    const payload = validPayload({ name: 'Bot Submission', website: 'https://spam.example' });
    const res = await postContact(request, payload);
    expect(res.status()).toBe(201);
    expect((await res.json()).request.id).toBeNull();
    await login(page, 'superadmin');
    const list = await (await page.request.get(BASE_URL + '/api/admin/contact-requests')).json();
    expect(list.requests.some((r) => r.email === payload.email || r.message === payload.message)).toBe(false);
    await logout(page);
  });

  test('validation errors and cross-origin requests are rejected', async ({ request }) => {
    const bad = [
      [{ ...validPayload(), name: '' }, /name/i],
      [{ ...validPayload(), email: 'bad' }, /email/i],
      [{ ...validPayload(), role: 'wizard' }, /role/i],
      [{ ...validPayload(), plan: 'platinum' }, /plan|topic/i],
      [{ ...validPayload(), message: 'short' }, /message/i]
    ];
    for (const [payload, pattern] of bad) {
      const res = await postContact(request, payload);
      expect(res.status()).toBe(400);
      expect((await res.json()).error).toMatch(pattern);
    }
    const cross = await request.post(BASE_URL + '/api/contact', {
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      data: validPayload()
    });
    expect(cross.status()).toBe(403);
    const noOrigin = await request.post(BASE_URL + '/api/contact', {
      headers: { 'Content-Type': 'application/json' },
      data: validPayload()
    });
    expect(noOrigin.status()).toBe(403);
  });

  test('contact submissions are rate-limited per IP (5 per hour)', async ({ request }) => {
    const ip = 'contact-rl-' + Date.now().toString(36);
    let limited = false;
    for (let i = 0; i < 6; i++) {
      const res = await postContact(request, validPayload(), ip);
      if (i < 5) expect(res.status(), `attempt ${i + 1}`).toBe(201);
      else {
        expect(res.status()).toBe(429);
        const body = await res.json();
        expect(body.error).toMatch(/too many/i);
        expect(body.retryAfter).toBeGreaterThan(0);
        limited = true;
      }
    }
    expect(limited).toBe(true);
  });
});

test.describe('P4 contact admin RBAC', () => {
  test('only superadmins can list or update contact messages', async ({ browser, request }) => {
    const guest = await request.get(BASE_URL + '/api/admin/contact-requests');
    expect(guest.status()).toBe(401);

    for (const key of ['free', 'teacher', 'orgAdmin']) {
      const ctx = await browser.newContext();
      try {
        const session = await apiLogin(ctx.request, key);
        const headers = { Origin: BASE_URL, 'X-CSRF-Token': session.csrfToken };
        const list = await ctx.request.get(BASE_URL + '/api/admin/contact-requests', { headers: { Origin: BASE_URL } });
        expect(list.status(), `${key} list`).toBe(403);
        const patch = await ctx.request.patch(BASE_URL + '/api/admin/contact-requests/any-id', {
          headers, data: { status: 'read' }
        });
        expect(patch.status(), `${key} patch`).toBe(403);
      } finally {
        await ctx.close();
      }
    }

    const adminCtx = await browser.newContext();
    try {
      const session = await apiLogin(adminCtx.request, 'superadmin');
      const headers = { Origin: BASE_URL, 'X-CSRF-Token': session.csrfToken };
      const created = await postContact(adminCtx.request, validPayload({ name: 'RBAC Contact' }));
      expect(created.status()).toBe(201);
      const id = (await created.json()).request.id;
      const list = await adminCtx.request.get(BASE_URL + '/api/admin/contact-requests', { headers: { Origin: BASE_URL } });
      expect(list.status()).toBe(200);
      expect((await list.json()).requests.some((r) => r.id === id)).toBe(true);
      const badStatus = await adminCtx.request.patch(BASE_URL + '/api/admin/contact-requests/' + id, {
        headers, data: { status: 'deleted' }
      });
      expect(badStatus.status()).toBe(400);
      const missing = await adminCtx.request.patch(BASE_URL + '/api/admin/contact-requests/does-not-exist', {
        headers, data: { status: 'read' }
      });
      expect(missing.status()).toBe(404);
      const ok = await adminCtx.request.patch(BASE_URL + '/api/admin/contact-requests/' + id, {
        headers, data: { status: 'read' }
      });
      expect(ok.status()).toBe(200);
      expect((await ok.json()).request.status).toBe('read');
    } finally {
      await adminCtx.close();
    }
  });
});
