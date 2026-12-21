// P7/C1: Student (India) verification — signed upload link, private ID store,
// manual review, decision, short-lived staff view and 30-day retention metadata.
const { test, expect } = require('@playwright/test');
const { BASE_URL, login, apiLogin, apiCall } = require('./support/helpers');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

test.describe('P7 Student (India) verification', () => {
  test('upload page is gated and copy never asks for ID documents by email', async ({ page }) => {
    const guest = await page.request.get(BASE_URL + '/student-verification', { maxRedirects: 0 });
    expect(guest.status()).toBe(302);
    expect(guest.headers()['location']).toContain('/login?next=%2Fstudent-verification');

    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const pricing = await page.request.get(BASE_URL + '/pricing');
    const html = await pricing.text();
    expect(html).toMatch(/never send ID documents by email/i);
    expect(html).not.toMatch(/Request with student ID/i);

    const privacy = await (await page.request.get(BASE_URL + '/privacy')).text();
    expect(privacy).toContain('STUDENT_IDS');
    expect(privacy).toMatch(/30 days/i);
  });

  test('one-time upload, superadmin review, approval and purge are server-verified', async ({ page, browser }) => {
    test.setTimeout(120000);
    const userSession = await apiLogin(page.request, 'free');
    const adminContext = await browser.newContext();
    const adminSession = await apiLogin(adminContext.request, 'superadmin');
    try {
      const created = await apiCall(page, 'POST', '/api/plans/request', {
        csrf: userSession.csrfToken,
        data: { plan: 'student_india', note: 'P7 verification flow test' }
      });
      expect(created.status(), await created.text()).toBe(201);
      const requestId = (await created.json()).request.id;

      const forbidden = await apiCall(page, 'POST', '/api/student-verification/token', {
        csrf: userSession.csrfToken, data: { requestId }
      });
      expect(forbidden.status()).toBe(403);

      const link = await adminContext.request.post(BASE_URL + '/api/student-verification/token', {
        headers: {
          Origin: BASE_URL,
          'Content-Type': 'application/json',
          'X-CSRF-Token': adminSession.csrfToken
        },
        data: { requestId }
      });
      expect(link.status(), await link.text()).toBe(201);
      const linkBody = await link.json();
      expect(linkBody.url).toMatch(/^\/student-verification\?token=/);
      const token = linkBody.token;
      expect(token).toBeTruthy();

      const status = await page.request.get(BASE_URL + '/api/student-verification?token=' + encodeURIComponent(token));
      expect(status.status()).toBe(200);
      const statusBody = await status.json();
      expect(statusBody.token.valid).toBe(true);
      expect(statusBody.verification.status).toBe('pending_upload');

      const badUpload = await page.request.post(BASE_URL + '/api/student-verification/upload', {
        headers: { Origin: BASE_URL, 'X-CSRF-Token': userSession.csrfToken },
        multipart: { token, file: { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('not an id') } }
      });
      expect(badUpload.status()).toBe(400);

      const upload = await page.request.post(BASE_URL + '/api/student-verification/upload', {
        headers: { Origin: BASE_URL, 'X-CSRF-Token': userSession.csrfToken },
        multipart: { token, file: { name: 'student-id.png', mimeType: 'image/png', buffer: PNG } }
      });
      expect(upload.status(), await upload.text()).toBe(200);
      expect((await upload.json()).status).toBe('pending_review');

      const reused = await page.request.post(BASE_URL + '/api/student-verification/upload', {
        headers: { Origin: BASE_URL, 'X-CSRF-Token': userSession.csrfToken },
        multipart: { token, file: { name: 'student-id.png', mimeType: 'image/png', buffer: PNG } }
      });
      expect(reused.status()).toBe(403);

      const list = await adminContext.request.get(BASE_URL + '/api/admin/student-verifications?status=pending_review');
      expect(list.status()).toBe(200);
      const verification = (await list.json()).verifications.find((v) => v.requestId === requestId);
      expect(verification).toBeTruthy();
      expect(verification.hasUpload).toBe(true);
      const id = verification.id;

      const view = await adminContext.request.get(BASE_URL + '/api/admin/student-verifications/' + id + '/view');
      expect(view.status()).toBe(200);
      const objectUrl = (await view.json()).url;
      const object = await adminContext.request.get(BASE_URL + objectUrl);
      expect(object.status()).toBe(200);
      expect(object.headers()['content-type']).toContain('image/png');
      expect(object.headers()['cache-control']).toBe('no-store');

      const decision = await adminContext.request.post(BASE_URL + '/api/admin/student-verifications/' + id + '/decision', {
        headers: {
          Origin: BASE_URL,
          'Content-Type': 'application/json',
          'X-CSRF-Token': adminSession.csrfToken
        },
        data: { status: 'approved' }
      });
      expect(decision.status(), await decision.text()).toBe(200);
      expect((await decision.json()).verification.verifiedUntil).toBeTruthy();

      const requests = await adminContext.request.get(BASE_URL + '/api/admin/plan-requests');
      const reviewed = (await requests.json()).requests.find((r) => r.id === requestId);
      expect(reviewed.status).toBe('approved');

      const purge = await adminContext.request.post(BASE_URL + '/api/admin/student-verifications/' + id + '/purge', {
        headers: { Origin: BASE_URL, 'Content-Type': 'application/json', 'X-CSRF-Token': adminSession.csrfToken },
        data: {}
      });
      expect(purge.status()).toBe(200);
      const afterPurge = await adminContext.request.get(BASE_URL + objectUrl);
      expect(afterPurge.status()).toBe(403);
    } finally {
      await adminContext.close();
    }
  });

  test('review APIs require superadmin role', async ({ page }) => {
    await login(page, 'orgAdmin');
    const list = await apiCall(page, 'GET', '/api/admin/student-verifications');
    expect(list.status()).toBe(403);
    const link = await apiCall(page, 'POST', '/api/student-verification/token', {
      data: { requestId: 'e2e-pr-india' }
    });
    expect(link.status()).toBe(403);
  });
});
