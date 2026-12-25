// P9: editorials/hints + mentor, discussions/solutions, company-style sets,
// rated weekly contests, timed assessments and integrity checks.
const { test, expect } = require('@playwright/test');
const { BASE_URL, login, apiLogin, apiCall } = require('./support/helpers');

test.describe('P9 advanced features', () => {
  test('problem has hints, an editorial and a working mentor (guided or AI)', async ({ page, request }) => {
    await login(page, 'free');
    await page.goto(BASE_URL + '/practice/p017', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#problemHints details.hint-card')).toHaveCount(3);
    await expect(page.locator('#problemEditorial details.editorial-card')).toContainText(/reference solution \(Python\)/i);
    await page.locator('#problemHints details.hint-card summary').first().click();
    await expect(page.locator('#problemHints details.hint-card').first()).toHaveAttribute('open', '');

    await page.locator('#mentorInput').fill('What edge cases should I check?');
    await page.locator('#mentorAskBtn').click();
    await expect(page.locator('#mentorStatus')).toContainText('Reply ready');
    await expect(page.locator('#mentorReply')).not.toBeEmpty();
    const modeText = (await page.locator('#mentorMode').innerText()).trim();
    expect(['Guided hints', 'AI-generated guidance']).toContain(modeText);
    if (modeText === 'Guided hints') {
      await expect(page.locator('#mentorReply')).toContainText(/Edge-case checklist/i);
    }

    const session = await page.request.get(BASE_URL + '/api/me').then((r) => r.json());
    const mentorApi = await apiCall(page, 'POST', '/api/mentor', {
      csrf: session.csrfToken,
      data: { problemId: 'p001', message: 'Give me a hint for this problem.' }
    });
    expect(mentorApi.status()).toBe(200);
    const mentorBody = await mentorApi.json();
    expect(['guided', 'ai']).toContain(mentorBody.mode);
    expect(mentorBody.reply.length).toBeGreaterThan(20);

    const guest = await request.post(BASE_URL + '/api/mentor', {
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { problemId: 'p001', message: 'hi' }
    });
    expect(guest.status()).toBe(401);
  });

  test('discussions and solution sharing support post, vote, delete and ownership checks', async ({ page, browser }) => {
    const first = await login(page, 'student');
    const secondCtx = await browser.newContext();
    const secondPage = await secondCtx.newPage();
    const second = await apiLogin(secondPage.request, 'student2');

    const created = await apiCall(page, 'POST', '/api/discussions', {
      csrf: first.csrfToken,
      data: { problemId: 'p005', kind: 'discussion', title: 'Equal maxima?', body: 'How should I handle equal maxima?' }
    });
    expect(created.status(), await created.text()).toBe(201);
    const post = (await created.json()).post;
    expect(post.kind).toBe('discussion');

    const solution = await apiCall(secondPage, 'POST', '/api/discussions', {
      csrf: second.csrfToken,
      data: {
        problemId: 'p005', kind: 'solution', title: 'Simple comparison',
        body: 'Compare the first two and then the third.', language: 'python',
        code: 'a, b, c = map(int, input().split())\nprint(max(a, b, c))'
      }
    });
    expect(solution.status(), await solution.text()).toBe(201);
    const solPost = (await solution.json()).post;

    const listed = await apiCall(page, 'GET', '/api/discussions?problemId=p005');
    expect(listed.status()).toBe(200);
    const posts = (await listed.json()).posts;
    expect(posts.some((p) => p.id === post.id)).toBe(true);
    expect(posts.some((p) => p.id === solPost.id && p.code.includes('max(a, b, c)'))).toBe(true);

    const voted = await apiCall(secondPage, 'POST', '/api/discussions/' + post.id, { csrf: second.csrfToken, data: {} });
    expect(voted.status()).toBe(200);
    expect((await voted.json()).votes).toBe(1);

    const foreignDelete = await apiCall(secondPage, 'DELETE', '/api/discussions/' + post.id, { csrf: second.csrfToken });
    expect(foreignDelete.status()).toBe(403);

    const ownDelete = await apiCall(secondPage, 'DELETE', '/api/discussions/' + solPost.id, { csrf: second.csrfToken });
    expect(ownDelete.status()).toBe(200);
    expect((await apiCall(page, 'DELETE', '/api/discussions/' + post.id, { csrf: first.csrfToken })).status()).toBe(200);
    const finalList = await (await apiCall(page, 'GET', '/api/discussions?problemId=p005')).json();
    expect(finalList.posts.some((p) => p.id === post.id || p.id === solPost.id)).toBe(false);
    await secondCtx.close();
  });

  test('problem page discussion UI posts, loads and deletes a post', async ({ page }) => {
    await login(page, 'student');
    page.on('dialog', (d) => d.accept());
    await page.goto(BASE_URL + '/practice/p006', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => { const el = document.getElementById('postList'); return el && !el.textContent.includes('Loading'); });
    await expect(page.locator('#postList')).toContainText('No posts yet');
    await page.locator('#postBody').fill('UI question about recursion base cases.');
    await page.locator('#postSubmitBtn').click();
    await expect(page.locator('#postStatus')).toContainText('Posted.');
    await expect(page.locator('#postList')).toContainText('UI question about recursion base cases.');
    await page.locator('#postKind').selectOption('solution');
    await expect(page.locator('#solutionFields')).toBeVisible();
    await page.locator('#postTitle').fill('Loop version');
    await page.locator('#postBody').fill('Iterative approach.');
    await page.locator('#copyCurrentCodeBtn').click();
    await expect(page.locator('#postCode')).not.toHaveValue('');
    await page.locator('#postSubmitBtn').click();
    await expect(page.locator('#postList')).toContainText('Loop version');
    await expect(page.locator('#postList')).toContainText('Solution');
    const cards = page.locator('#postList .post-card');
    await expect(cards).toHaveCount(2);
    for (let i = 0; i < 2; i += 1) {
      const before = await cards.count();
      await page.locator('#postList [data-post-action="delete"]').first().click();
      await expect(cards).toHaveCount(before - 1);
    }
  });

  test('company-style sets filter the practice page and interview hub links them', async ({ page }) => {
    await login(page, 'free');
    await page.goto(BASE_URL + '/practice', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#companySheetGrid [data-sheet-card]')).toHaveCount(4);
    await expect(page.locator('#practiceSheets')).toContainText('not verified questions from any named company');
    await page.goto(BASE_URL + '/practice?sheet=product-company-style', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#activeSheetText')).toContainText('Product Company Style');
    await expect(page.locator('#rows tr[data-id]:visible')).toHaveCount(20);
    await expect(page.locator('#count')).toContainText('20 problems in Product Company Style');

    await page.goto(BASE_URL + '/interview', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('a[href="/practice?sheet=product-company-style"]').first()).toBeVisible();
    await expect(page.locator('#companyStyleTitle')).toContainText('Company-style interview sets');
  });

  test('rated weekly contest start, finish, rating and one-attempt rule are server-backed', async ({ page, request }) => {
    const session = await login(page, 'paid');
    const viewBefore = await (await page.request.get(BASE_URL + '/api/contests/current')).json();
    expect(viewBefore.signedIn).toBe(true);
    expect(viewBefore.contest.problems).toHaveLength(5);
    expect(viewBefore.contest.maxScore).toBeGreaterThan(0);
    expect(viewBefore.myAttempt).toBeNull();

    const started = await apiCall(page, 'POST', '/api/contests/start', { csrf: session.csrfToken, data: {} });
    expect(started.status(), await started.text()).toBe(200);
    const startedView = await started.json();
    expect(startedView.myAttempt.active).toBe(true);
    const attemptId = startedView.myAttempt.id;
    expect(startedView.myAttempt.endsAt).toBeTruthy();

    const again = await apiCall(page, 'POST', '/api/contests/start', { csrf: session.csrfToken, data: {} });
    expect(again.status()).toBe(200);
    expect((await again.json()).myAttempt.id).toBe(attemptId);

    const finished = await apiCall(page, 'POST', '/api/contests/finish', { csrf: session.csrfToken, data: {} });
    expect(finished.status(), await finished.text()).toBe(200);
    const view = await finished.json();
    expect(view.myAttempt.active).toBe(false);
    expect(view.myAttempt.score).toBe(0);
    expect(view.myAttempt.ratingBefore).toBe(1200);
    expect(view.myAttempt.ratingAfter).toBe(1185);
    expect(view.myAttempt.ratingDelta).toBe(-15);
    expect(view.standings.some((r) => r.username === 'e2e_paid')).toBe(true);
    expect(['Gold', 'Silver', 'Bronze']).toContain(view.standings[0].badge);

    const after = await apiCall(page, 'POST', '/api/contests/start', { csrf: session.csrfToken, data: {} });
    expect(after.status()).toBe(200);
    expect((await after.json()).myAttempt.id).toBe(attemptId);

    const guest = await request.get(BASE_URL + '/api/contests/current');
    expect(guest.status()).toBe(200);
    const guestView = await guest.json();
    expect(guestView.signedIn).toBe(false);
    expect(guestView.myAttempt).toBeNull();
  });

  test('rated contest UI starts and finishes an attempt', async ({ page }) => {
    await login(page, 'free');
    page.on('dialog', (d) => d.accept());
    await page.goto(BASE_URL + '/compete', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#weeklyStart')).toBeVisible({ timeout: 10000 });
    await page.locator('#weeklyStart').click();
    await expect(page.locator('#attemptCountdown')).toBeVisible();
    await expect(page.locator('#weeklyFinish')).toBeVisible();
    await page.locator('#weeklyFinish').click();
    await expect(page.locator('#weeklyBody')).toContainText('Attempt finished');
    await expect(page.locator('#weeklyBody')).toContainText('Practice rating:');
    await expect(page.locator('#weeklyBody')).toContainText('This week’s standings');
  });

  test('assessments API enforces staff creation, one attempt, results and integrity RBAC', async ({ page, browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    const admin = await apiLogin(adminPage.request, 'superadmin');
    const created = await apiCall(adminPage, 'POST', '/api/assessments', {
      csrf: admin.csrfToken,
      data: { title: 'P9 API screening', description: 'API test assessment', durationMinutes: 30, problemIds: ['p001', 'p017'] }
    });
    expect(created.status(), await created.text()).toBe(201);
    const assessment = (await created.json()).assessment;
    expect(assessment.passScore).toBe(180);
    expect(assessment.institutionId).toBeNull();

    const student = await login(page, 'student');
    const list = await (await apiCall(page, 'GET', '/api/assessments')).json();
    expect(list.assessments.some((a) => a.id === assessment.id && a.myAttempt === null)).toBe(true);
    expect(list.managed).toEqual([]);

    const forbiddenCreate = await apiCall(page, 'POST', '/api/assessments', {
      csrf: student.csrfToken,
      data: { title: 'Student attempt', problemIds: ['p001'] }
    });
    expect(forbiddenCreate.status()).toBe(403);

    const started = await apiCall(page, 'POST', '/api/assessments/' + assessment.id + '/start', { csrf: student.csrfToken, data: {} });
    expect(started.status()).toBe(200);
    const startBody = await started.json();
    expect(startBody.attempt.active).toBe(true);
    expect(startBody.attempt.maxScore).toBe(300);
    expect(startBody.assessment.problems).toHaveLength(2);

    const again = await apiCall(page, 'POST', '/api/assessments/' + assessment.id + '/start', { csrf: student.csrfToken, data: {} });
    expect(again.status()).toBe(200);
    expect((await again.json()).attempt.id).toBe(startBody.attempt.id);

    const finished = await apiCall(page, 'POST', '/api/assessments/' + assessment.id + '/finish', { csrf: student.csrfToken, data: {} });
    expect(finished.status()).toBe(200);
    const finishBody = await finished.json();
    expect(finishBody.attempt.active).toBe(false);
    expect(finishBody.attempt.score).toBe(0);
    expect(finishBody.attempt.passed).toBe(false);

    const detailStudent = await (await apiCall(page, 'GET', '/api/assessments/' + assessment.id)).json();
    expect(detailStudent.myAttempt.finishedAt).toBeTruthy();
    expect(detailStudent.attempts).toBeNull();
    expect((await apiCall(page, 'GET', '/api/assessments/' + assessment.id + '/integrity')).status()).toBe(403);

    const managed = await (await apiCall(adminPage, 'GET', '/api/assessments')).json();
    const managedItem = managed.managed.find((a) => a.id === assessment.id);
    expect(managedItem.attemptCount).toBe(1);
    expect(managedItem.finishedCount).toBe(1);
    const detailAdmin = await (await apiCall(adminPage, 'GET', '/api/assessments/' + assessment.id)).json();
    expect(detailAdmin.attempts).toHaveLength(1);
    expect(detailAdmin.attempts[0].username).toBe('e2e_student');
    expect(detailAdmin.attempts[0].passed).toBe(false);

    const integrity = await apiCall(adminPage, 'GET', '/api/assessments/' + assessment.id + '/integrity');
    expect(integrity.status()).toBe(200);
    const integrityBody = await integrity.json();
    expect(Array.isArray(integrityBody.pairs)).toBe(true);
    expect(integrityBody.attemptsChecked).toBe(1);

    const archive = await apiCall(adminPage, 'DELETE', '/api/assessments/' + assessment.id, { csrf: admin.csrfToken });
    expect(archive.status()).toBe(200);
    await adminCtx.close();
  });

  test('staff create assessment in UI and learner takes it from the assessments page', async ({ page, browser }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    await login(adminPage, 'superadmin');
    await adminPage.goto(BASE_URL + '/assessments', { waitUntil: 'domcontentloaded' });
    await expect(adminPage.locator('#staffSection')).toBeVisible({ timeout: 10000 });
    await adminPage.waitForFunction(() => document.querySelectorAll('#asProblems input[name="asProblem"]').length > 0, null, { timeout: 10000 });
    await adminPage.locator('#asTitle').fill('P9 UI screening');
    await adminPage.locator('#asDuration').fill('20');
    await adminPage.locator('#asProblems input[value="p001"]').check();
    await adminPage.locator('#asProblems input[value="p002"]').check();
    await adminPage.locator('#asCreateBtn').click();
    await expect(adminPage.locator('#asStatus')).toContainText('Assessment created');
    await expect(adminPage.locator('#managedList')).toContainText('P9 UI screening');

    await login(page, 'student');
    page.on('dialog', (d) => d.accept());
    await page.goto(BASE_URL + '/assessments', { waitUntil: 'domcontentloaded' });
    const card = page.locator('#assessmentList [data-assessment-id]').filter({ hasText: 'P9 UI screening' });
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.locator('button[data-action="start"]').click();
    await expect(page.locator('#attemptPanel')).toBeVisible();
    await expect(page.locator('#attemptTitle')).toHaveText('P9 UI screening');
    await expect(page.locator('#acTimer')).toBeVisible();
    await expect(page.locator('#attemptBody a[href="/practice/p001"]')).toBeVisible();
    await page.locator('#acFinish').click();
    await expect(page.locator('#attemptStatus')).toHaveText(/Passed|Not passed/);
    await expect(page.locator('#attemptBody')).toContainText('/ 200 points');
    await adminCtx.close();
  });

  test('/assessments is gated for guests', async ({ request }) => {
    const res = await request.get(BASE_URL + '/assessments', { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers()['location']).toContain('/login?next=%2Fassessments');
  });
});
