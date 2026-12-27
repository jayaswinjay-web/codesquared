// P8: Learning-loop parity features — practice sheets, notes and lesson sync,
// submission history, activity calendar, interview prep answers and quiz sprint.
const { test, expect } = require('@playwright/test');
const { BASE_URL, login, apiCall } = require('./support/helpers');

test.describe('P8 learning loop and competitor parity', () => {
  test('practice sheets filter the problem list and topic deep links work', async ({ page }) => {
    await login(page, 'free');
    await page.goto(BASE_URL + '/practice', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#sheetGrid [data-sheet-card]')).toHaveCount(7);
    await expect(page.locator('#companySheetGrid [data-sheet-card]')).toHaveCount(4);
    await expect(page.locator('#practiceSheets')).toContainText('Practice sheets');
    await expect(page.locator('#practiceSheets')).toContainText('Company-style interview sets');
    await expect(page.locator('#panelProblems')).toBeVisible();
    await expect(page.locator('#pagerStatus')).toContainText('Showing 30 of 200 problems');
    await page.locator('#tabSheets').click();
    await expect(page.locator('#panelSheets')).toBeVisible();
    await expect(page.locator('#panelProblems')).toBeHidden();
    await expect(page.locator('#sheetGrid [data-sheet-card]').first()).toBeVisible();
    await page.locator('#tabProblems').click();
    await expect(page.locator('#panelProblems')).toBeVisible();

    await page.goto(BASE_URL + '/practice?sheet=interview-warmup', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#activeSheetBar')).toBeVisible();
    await expect(page.locator('#activeSheetText')).toContainText('Interview Warmup');
    await expect(page.locator('#count')).toContainText('25 problems in Interview Warmup');
    const visibleRows = page.locator('#rows tr[data-id]:visible');
    await expect(visibleRows).toHaveCount(25);
    const ids = await visibleRows.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-id')));
    expect(ids).toContain('p017');
    expect(ids).toContain('p154');

    await page.goto(BASE_URL + '/practice?topic=Arrays', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#topic')).toHaveValue('Arrays');
    const topics = await page.locator('#rows tr[data-id]:visible').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-topics') || ''));
    expect(topics.length).toBeGreaterThan(10);
    for (const t of topics) expect(t.split(' ')).toContain('Arrays');
  });

  test('practice sheet progress reflects solved problems', async ({ page }) => {
    await login(page, 'paid');
    await page.goto(BASE_URL + '/practice', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.setItem('code_squared_progress_v1', JSON.stringify({
      solved: { p001: { title: 'Hello CODE SQUARED', difficulty: 'Beginner' } },
      bookmarks: {}, activity: {}, notes: {}, submissions: [], xp: 10, streak: 1
    })));
    await page.goto(BASE_URL + '/practice?sheet=start-here', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-sheet-progress="start-here"]')).toHaveText('1 of 30 solved');
    await expect(page.locator('#rows tr[data-id="p001"] [data-status]')).toContainText('Solved');
  });

  test('problem page has notes sync, navigation, related problems and submission history', async ({ page }) => {
    await login(page, 'free');
    await page.goto(BASE_URL + '/practice/p001', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#notesArea')).toBeVisible();
    await expect(page.locator('.notes-box')).toContainText('My notes');
    await expect(page.locator('nav[aria-label="Problem navigation"] a[href="/practice/p002"]')).toBeVisible();
    await expect(page.locator('.problem-desc a[href^="/practice/p"]').first()).toBeVisible();
    await expect(page.locator('#mySubmissions')).not.toContainText('Loading your submissions');
    await expect(page.locator('#mySubmissions')).toContainText(/No verified submissions|Accepted|Wrong answer|Attempted/);

    await page.locator('#notesArea').fill('Remember to print the exact string.');
    await page.locator('#saveNotesBtn').click();
    await expect(page.locator('#notesStatus')).toContainText('Saved to your account');
    const progress = (await (await apiCall(page, 'GET', '/api/progress')).json()).progress;
    expect(progress.notes.p001).toBe('Remember to print the exact string.');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#notesArea')).toHaveValue('Remember to print the exact string.');

    await page.locator('#notesArea').fill('');
    await page.locator('#saveNotesBtn').click();
    await expect(page.locator('#notesStatus')).toContainText('Saved to your account');
    const cleaned = (await (await apiCall(page, 'GET', '/api/progress')).json()).progress;
    expect(cleaned.notes.p001).toBeUndefined();
  });

  test('lesson progress syncs to the account and can be unmarked', async ({ page }) => {
    const session = await login(page, 'paid');
    await apiCall(page, 'POST', '/api/progress', { csrf: session.csrfToken, data: { progress: { lessons: [] } } });

    await page.goto(BASE_URL + '/learn/python-basics/lesson-1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#markReadBtn')).toContainText('Mark lesson read');
    await page.locator('#markReadBtn').click();
    await expect(page.locator('#lessonStatus')).toContainText('saved to your account');
    const after = (await (await apiCall(page, 'GET', '/api/progress')).json()).progress;
    expect(after.lessons).toContain('l01');

    await page.goto(BASE_URL + '/learn/python-basics', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#trackProgress')).toContainText('1 of 20 lessons marked read');

    await page.goto(BASE_URL + '/learn/python-basics/lesson-1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#markReadBtn')).toHaveText('Read');
    await page.locator('#markReadBtn').click();
    await expect(page.locator('#lessonStatus')).toContainText('unmarked');
    const cleaned = (await (await apiCall(page, 'GET', '/api/progress')).json()).progress;
    expect(cleaned.lessons).not.toContain('l01');
  });

  test('progress API merges notes and lessons but keeps solved, XP and streak server-authoritative', async ({ page }) => {
    const session = await login(page, 'india');
    const before = (await (await apiCall(page, 'GET', '/api/progress')).json()).progress;
    const res = await apiCall(page, 'POST', '/api/progress', {
      csrf: session.csrfToken,
      data: {
        progress: {
          notes: { p002: 'Use a seen map for the second visit.', bad_key: 'ignored' },
          lessons: ['l01', 'l02', 'bogus', 'l01'],
          solved: { p002: { verified: true } },
          xp: 5000,
          streak: 50
        }
      }
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.progress.notes.p002).toBe('Use a seen map for the second visit.');
    expect(body.progress.notes.bad_key).toBeUndefined();
    expect(body.progress.lessons).toEqual(['l01', 'l02']);
    expect(body.progress.solved).toEqual(before.solved);
    expect(body.progress.xp).toBe(before.xp);
    expect(body.progress.streak).toBe(before.streak);

    const exported = await (await apiCall(page, 'GET', '/api/account/export')).json();
    expect(exported.progress.notes.p002).toBe('Use a seen map for the second visit.');
    expect(exported.progress.lessons).toEqual(['l01', 'l02']);

    const cleanup = await apiCall(page, 'POST', '/api/progress', {
      csrf: session.csrfToken,
      data: { progress: { notes: { p002: '' }, lessons: [] } }
    });
    const cleaned = (await cleanup.json()).progress;
    expect(cleaned.notes.p002).toBeUndefined();
    expect(cleaned.lessons).toEqual([]);
  });

  test('profile shows recent submissions and dashboard shows the activity calendar', async ({ page }) => {
    await login(page, 'student');
    await page.goto(BASE_URL + '/profile', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#submissions')).toBeAttached();
    await expect(page.locator('#submissionList')).not.toContainText('Loading your submissions');
    await expect(page.locator('#submissionList')).toContainText(/No verified submissions|Accepted|Wrong answer|Attempted/);

    await page.goto(BASE_URL + '/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#activityHeatmap .heat-cell')).toHaveCount(112);
    await expect(page.locator('#activitySummary')).not.toContainText('Loading');
    await expect(page.locator('#badgeGrid')).toContainText('Full track completed');
    await expect(page.locator('#recentLessons')).not.toContainText('Loading');
  });

  test('interview prep has core CS answers and practice links', async ({ page }) => {
    await page.goto(BASE_URL + '/interview', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Interview prep');
    await expect(page.locator('details.qa-card')).toHaveCount(19);
    await expect(page.locator('a[href="/practice?topic=Arrays"]').first()).toBeVisible();
    await expect(page.locator('a[href="/practice?sheet=interview-warmup"]').first()).toBeVisible();
    await page.locator('details.qa-card summary').first().click();
    await expect(page.locator('details.qa-card').first()).toHaveAttribute('open', '');
  });

  test('quiz sprint plays from lesson quiz questions for signed-in learners', async ({ page }) => {
    await page.goto(BASE_URL + '/games', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#quizBody a[href="/login?next=%2Fgames"]')).toBeVisible();

    await login(page, 'free');
    await page.goto(BASE_URL + '/games', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#quizStartBtn')).toBeVisible({ timeout: 10000 });
    await page.locator('#quizStartBtn').click();
    await expect(page.locator('#quizQuestion')).toBeVisible();
    await expect(page.locator('.quiz-opt')).toHaveCount(4);
    for (let i = 0; i < 5; i++) {
      await expect(page.locator('#quizQuestion')).toBeVisible();
      await page.locator('.quiz-opt').first().click();
      await expect(page.locator('#quizFeedback')).toContainText(/Correct\.|Not quite\./);
      await expect(page.locator('#quizNextBtn')).toBeVisible();
      if (i < 4) {
        await page.locator('#quizNextBtn').click();
        await expect(page.locator('#quizQuestion')).toBeVisible();
      }
    }
    await page.locator('#quizEndBtn').click();
    await expect(page.locator('#quizBody')).toContainText(/You scored \d+ out of 5/);
    await expect(page.locator('#quizBody')).not.toContainText('Best score in this browser');
    await expect(page.locator('#quizCertBtn')).toBeVisible();
    await page.locator('#quizCertBtn').click();
    await expect(page.locator('#quizCertSection')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#quizCertCard')).toContainText('Certificate of Completion');
    await expect(page.locator('#quizCertCard')).toContainText('CODE SQUARED Quiz Sprint');
    await expect(page.locator('#quizCertCard .quiz-cert-qr svg')).toBeVisible();
    const credentialId = (await page.locator('#quizCertCard .quiz-cert-code').innerText()).trim();
    expect(credentialId).toMatch(/^QC-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    await page.locator('#quizCertClose').click();
    await expect(page.locator('#quizCertSection')).toBeHidden();

    // The credential ID independently verifies on the public verification page.
    await page.goto(BASE_URL + '/verify?code=' + encodeURIComponent(credentialId), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#verifyResult')).toContainText('Valid certificate', { timeout: 10000 });
    await expect(page.locator('#verifyResult')).toContainText(credentialId);
    await expect(page.locator('#verifyResult')).toContainText('E2E Free Learner');
    await expect(page.locator('#verifyResult')).toContainText('5 questions');
    await page.goto(BASE_URL + '/verify?code=QC-NOPE-NOPE', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#verifyResult')).toContainText('No CODE SQUARED certificate was found', { timeout: 10000 });
  });
});
