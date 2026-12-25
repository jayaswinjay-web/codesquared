// P10: discussion/solution reporting and superadmin moderation.
const { test, expect } = require('@playwright/test');
const { BASE_URL, login, apiLogin, apiCall } = require('./support/helpers');

test.describe('P10 community report and moderation', () => {
  test('learners can report posts once; superadmin can dismiss or delete reported posts', async ({ page, browser }) => {
    const author = await login(page, 'student');
    const reporterCtx = await browser.newContext();
    const reporterPage = await reporterCtx.newPage();
    const reporter = await apiLogin(reporterPage.request, 'student2');
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const admin = await apiLogin(adminPage.request, 'superadmin');
    const orgCtx = await browser.newContext();
    const orgPage = await orgCtx.newPage();
    const orgAdmin = await apiLogin(orgPage.request, 'orgAdmin');

    let postId = null;
    try {
      const created = await apiCall(page, 'POST', '/api/discussions', {
        csrf: author.csrfToken,
        data: { problemId: 'p020', kind: 'discussion', title: 'Report target post', body: 'A post that will be reported by another learner.' }
      });
      expect(created.status(), await created.text()).toBe(201);
      postId = (await created.json()).post.id;

      const ownReport = await apiCall(page, 'POST', '/api/discussions/report', {
        csrf: author.csrfToken, data: { postId, reason: 'self report' }
      });
      expect(ownReport.status()).toBe(400);

      const guestCtx = await browser.newContext();
      const guestReport = await guestCtx.request.post(BASE_URL + '/api/discussions/report', {
        headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
        data: { postId, reason: 'guest' }
      });
      expect(guestReport.status()).toBe(401);
      await guestCtx.close();

      const report = await apiCall(reporterPage, 'POST', '/api/discussions/report', {
        csrf: reporter.csrfToken, data: { postId, reason: 'Looks like spam' }
      });
      expect(report.status(), await report.text()).toBe(201);
      expect((await report.json()).reported).toBe(true);

      const again = await apiCall(reporterPage, 'POST', '/api/discussions/report', {
        csrf: reporter.csrfToken, data: { postId, reason: 'Still spam' }
      });
      expect(again.status()).toBe(200);
      expect((await again.json()).reported).toBe(true);

      const listedForReporter = await (await apiCall(reporterPage, 'GET', '/api/discussions?problemId=p020')).json();
      expect(listedForReporter.posts.find((p) => p.id === postId).reported).toBe(true);
      const listedForAuthor = await (await apiCall(page, 'GET', '/api/discussions?problemId=p020')).json();
      expect(listedForAuthor.posts.find((p) => p.id === postId).reported).toBe(false);

      expect((await apiCall(orgPage, 'GET', '/api/admin/discussion-reports')).status()).toBe(403);
      expect((await apiCall(orgPage, 'PATCH', '/api/admin/discussion-reports', {
        csrf: orgAdmin.csrfToken, data: { id: 'x', action: 'dismiss' }
      })).status()).toBe(403);

      const adminList = await apiCall(adminPage, 'GET', '/api/admin/discussion-reports?status=open');
      expect(adminList.status()).toBe(200);
      const adminData = await adminList.json();
      const item = adminData.reports.find((r) => r.postId === postId);
      expect(item).toBeTruthy();
      expect(item.reason).toBe('Still spam');
      expect(item.postTitle).toBe('Report target post');
      expect(item.postExcerpt).toContain('reported by another learner');
      expect(item.reporterUsername).toBe('e2e_student2');
      expect(adminData.openCount).toBeGreaterThanOrEqual(1);

      const dismissed = await apiCall(adminPage, 'PATCH', '/api/admin/discussion-reports', {
        csrf: admin.csrfToken, data: { id: item.id, action: 'dismiss' }
      });
      expect(dismissed.status(), await dismissed.text()).toBe(200);
      const dismissedList = await (await apiCall(adminPage, 'GET', '/api/admin/discussion-reports?status=dismissed')).json();
      expect(dismissedList.reports.some((r) => r.id === item.id && r.status === 'dismissed')).toBe(true);

      // A new report reopens the same report row.
      const reopened = await apiCall(reporterPage, 'POST', '/api/discussions/report', {
        csrf: reporter.csrfToken, data: { postId, reason: 'Re-reported after dismissal' }
      });
      expect(reopened.status()).toBe(200);
      const reopenedList = await (await apiCall(adminPage, 'GET', '/api/admin/discussion-reports?status=open')).json();
      const reopenedItem = reopenedList.reports.find((r) => r.postId === postId);
      expect(reopenedItem).toBeTruthy();
      expect(reopenedItem.reason).toBe('Re-reported after dismissal');

      const removed = await apiCall(adminPage, 'PATCH', '/api/admin/discussion-reports', {
        csrf: admin.csrfToken, data: { id: reopenedItem.id, action: 'remove' }
      });
      expect(removed.status(), await removed.text()).toBe(200);
      expect((await removed.json()).postDeleted).toBe(true);
      const after = await (await apiCall(page, 'GET', '/api/discussions?problemId=p020')).json();
      expect(after.posts.some((p) => p.id === postId)).toBe(false);
      postId = null;

      const actioned = await (await apiCall(adminPage, 'GET', '/api/admin/discussion-reports?status=actioned')).json();
      expect(actioned.reports.some((r) => r.postId === reopenedItem.postId && r.status === 'actioned' && r.postExists === false)).toBe(true);
      const audit = await (await apiCall(adminPage, 'GET', '/api/admin/audit?q=discussion')).json();
      const actions = (audit.logs || audit.events || audit.entries || []).map((e) => e.action);
      expect(actions.some((a) => a === 'discussion_report.actioned' || a === 'discussion.deleted' || a === 'discussion.reported')).toBe(true);
    } finally {
      if (postId) {
        await apiCall(adminPage, 'DELETE', '/api/discussions/' + postId, { csrf: admin.csrfToken }).catch(() => {});
      }
      await author;
      await orgCtx.close();
      await adminCtx.close();
      await reporterCtx.close();
    }
  });

  test('problem report button and admin Reports tab work in the UI', async ({ page, browser }) => {
    const author = await login(page, 'student');
    const created = await apiCall(page, 'POST', '/api/discussions', {
      csrf: author.csrfToken,
      data: { problemId: 'p021', kind: 'discussion', title: 'UI report target', body: 'Post reported through the problem page UI.' }
    });
    expect(created.status()).toBe(201);
    const postId = (await created.json()).post.id;

    const reporterCtx = await browser.newContext();
    const reporterPage = await reporterCtx.newPage();
    await login(reporterPage, 'student2');
    reporterPage.on('dialog', (d) => d.accept('Spam test reason'));
    await reporterPage.goto(BASE_URL + '/practice/p021', { waitUntil: 'domcontentloaded' });
    const card = reporterPage.locator('#postList [data-post-id="' + postId + '"]');
    await expect(card).toBeVisible();
    const reportBtn = card.locator('[data-post-action="report"]');
    await expect(reportBtn).toHaveText('Report');
    await expect(reportBtn).toHaveAttribute('aria-pressed', 'false');
    await reportBtn.click();
    await expect(card.locator('[data-post-action="report"]')).toHaveText('Reported');
    await expect(card.locator('[data-post-action="report"]')).toBeDisabled();
    await expect(reporterPage.locator('#postStatus')).toContainText('Reported to moderators');
    await reporterPage.reload({ waitUntil: 'domcontentloaded' });
    await expect(reporterPage.locator('#postList [data-post-id="' + postId + '"] [data-post-action="report"]')).toHaveText('Reported');

    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    await login(adminPage, 'superadmin');
    adminPage.on('dialog', (d) => d.accept());
    await adminPage.goto(BASE_URL + '/admin#reports', { waitUntil: 'domcontentloaded' });
    await expect(adminPage.locator('#tabBtnReports')).toBeVisible();
    await expect(adminPage.locator('#reportList')).toContainText('UI report target');
    await expect(adminPage.locator('#reportList')).toContainText('Spam test reason');
    await adminPage.locator('#reportList button[data-report-action="remove"]').first().click();
    await expect(adminPage.locator('#globalAlert')).toContainText('Reported post deleted');
    await expect(adminPage.locator('#reportList')).not.toContainText('UI report target');
    await reporterPage.reload({ waitUntil: 'domcontentloaded' });
    await expect(reporterPage.locator('#postList [data-post-id="' + postId + '"]')).toHaveCount(0);

    await adminCtx.close();
    await reporterCtx.close();
  });
});
