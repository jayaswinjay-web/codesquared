// P1 C2/C3: leaderboard privacy controls and guarded account deletion with ownership transfer.
const { test, expect } = require('@playwright/test');
const {
  BASE_URL, ACCOUNTS, PASSWORD, login, logout, apiLogin, apiCall
} = require('./support/helpers');

test.describe('P1 C2: leaderboard privacy', () => {
  test('leaderboard includes opted-in adults and excludes hidden or minor learners', async ({ request }) => {
    const res = await request.get(BASE_URL + '/api/leaderboard');
    expect(res.status()).toBe(200);
    const body = await res.json();
    const names = body.leaderboard.map((r) => r.username);
    expect(names).toContain('e2e_student');
    expect(names).toContain('e2e_privacy');
    expect(names).not.toContain('e2e_minor');
    expect(names).not.toContain('e2e_hidden');
    // Rows never include private fields.
    for (const row of body.leaderboard) {
      expect(Object.keys(row).sort()).toEqual(['display_name', 'institution', 'solved_count', 'streak', 'username', 'xp']);
      expect(JSON.stringify(row)).not.toMatch(/@e2e\.|password|email/i);
    }
  });

  test('profile API exposes and persists leaderboard visibility and minor flags', async ({ page }) => {
    const { csrfToken } = await login(page, 'privacy');
    const getRes = await apiCall(page, 'GET', '/api/profile');
    expect(getRes.status()).toBe(200);
    const initial = await getRes.json();
    expect(initial.profile.leaderboardVisible).toBe(true);
    expect(initial.profile.isMinor).toBe(false);

    // Hide from leaderboard.
    const hide = await apiCall(page, 'POST', '/api/profile', {
      csrf: csrfToken,
      data: {
        displayName: initial.user.displayName, bio: initial.profile.bio, country: initial.profile.country,
        githubUrl: initial.profile.githubUrl, websiteUrl: initial.profile.websiteUrl,
        leaderboardVisible: false, isMinor: false
      }
    });
    expect(hide.status()).toBe(200);
    expect((await hide.json()).profile.leaderboardVisible).toBe(false);
    let board = await (await page.request.get(BASE_URL + '/api/leaderboard')).json();
    expect(board.leaderboard.map((r) => r.username)).not.toContain('e2e_privacy');

    // Marking under-18 also hides even when visibility is true.
    const minor = await apiCall(page, 'POST', '/api/profile', {
      csrf: csrfToken,
      data: {
        displayName: initial.user.displayName, bio: initial.profile.bio, country: initial.profile.country,
        githubUrl: initial.profile.githubUrl, websiteUrl: initial.profile.websiteUrl,
        leaderboardVisible: true, isMinor: true
      }
    });
    expect(minor.status()).toBe(200);
    expect((await minor.json()).profile.isMinor).toBe(true);
    board = await (await page.request.get(BASE_URL + '/api/leaderboard')).json();
    expect(board.leaderboard.map((r) => r.username)).not.toContain('e2e_privacy');

    // Restore defaults for other tests.
    const restore = await apiCall(page, 'POST', '/api/profile', {
      csrf: csrfToken,
      data: {
        displayName: initial.user.displayName, bio: initial.profile.bio, country: initial.profile.country,
        githubUrl: initial.profile.githubUrl, websiteUrl: initial.profile.websiteUrl,
        leaderboardVisible: true, isMinor: false
      }
    });
    expect(restore.status()).toBe(200);
    board = await (await page.request.get(BASE_URL + '/api/leaderboard')).json();
    expect(board.leaderboard.map((r) => r.username)).toContain('e2e_privacy');
    await logout(page);
  });

  test('profile page controls toggle privacy settings and the privacy policy explains them', async ({ page }) => {
    await login(page, 'privacy');
    async function openLoadedProfile() {
      await page.goto(BASE_URL + '/profile', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#pfDisplayName')).toHaveValue('E2E Privacy Learner');
    }
    await openLoadedProfile();
    const visible = page.locator('#pfLeaderboardVisible');
    const minor = page.locator('#pfIsMinor');
    await expect(visible).toBeVisible();
    await expect(minor).toBeVisible();
    await expect(visible).toBeChecked();
    await expect(minor).not.toBeChecked();
    await visible.uncheck();
    await page.locator('#profileSaveBtn').click();
    await expect(page.locator('#profileMsg')).toContainText(/saved/i);
    await openLoadedProfile();
    await expect(page.locator('#pfLeaderboardVisible')).not.toBeChecked();
    await page.locator('#pfLeaderboardVisible').check();
    await page.locator('#profileSaveBtn').click();
    await expect(page.locator('#profileMsg')).toContainText(/saved/i);
    await openLoadedProfile();
    await expect(page.locator('#pfLeaderboardVisible')).toBeChecked();

    await page.goto(BASE_URL + '/privacy', { waitUntil: 'domcontentloaded' });
    const text = await page.locator('body').innerText();
    expect(text).toMatch(/leaderboard/i);
    expect(text).toMatch(/opt out|opt-out|turn off|hide/i);
    expect(text).toMatch(/under 18|minor/i);
    expect(text).toMatch(/username.*display name|display name.*username/i);
  });
});

test.describe('P1 C3: account deletion impact preview and ownership transfer', () => {
  test('impact preview lists taught classes, students, assignments and eligible transfer candidates', async ({ page }) => {
    await login(page, 'delTeacherA');
    const res = await page.request.get(BASE_URL + '/api/account/delete');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.impact.totalClasses).toBe(1);
    expect(body.impact.totalStudents).toBe(1);
    expect(body.impact.totalAssignments).toBe(1);
    const cls = body.impact.taughtClasses.find((c) => c.id === 'e2e-del-class-a');
    expect(cls).toBeTruthy();
    expect(cls.studentCount).toBe(1);
    expect(cls.assignmentCount).toBe(1);
    const candidateIds = body.impact.transferCandidates.map((c) => c.id);
    expect(candidateIds).toContain('e2e-teacher');
    expect(candidateIds).not.toContain('e2e-del-teacher-a');
    expect(candidateIds).not.toContain('e2e-student');
    expect(candidateIds).not.toContain('e2e-other-teacher');
    await logout(page);
  });

  test('deleting a teacher without transfer or acknowledgement is refused and account remains', async ({ page }) => {
    await login(page, 'delTeacherA');
    const res = await apiCall(page, 'POST', '/api/account/delete', {
      csrf: (await page.request.get(BASE_URL + '/api/me').then((r) => r.json())).csrfToken,
      data: { confirm: 'DELETE' }
    });
    expect(res.status()).toBe(409);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.code).toBe('has_taught_classes');
    expect(body.impact.totalClasses).toBe(1);
    expect(body.impact.totalStudents).toBe(1);
    // Still signed in and able to load the protected API.
    const me = await page.request.get(BASE_URL + '/api/profile');
    expect(me.status()).toBe(200);
    await logout(page);
  });

  test('invalid transfer targets are rejected before anything is deleted', async ({ page }) => {
    const { csrfToken } = await login(page, 'delTeacherA');
    for (const target of ['e2e-student', 'e2e-other-teacher', 'e2e-del-teacher-a', 'does-not-exist']) {
      const res = await apiCall(page, 'POST', '/api/account/delete', {
        csrf: csrfToken,
        data: { confirm: 'DELETE', transferTo: target }
      });
      expect([400, 403, 404], `transfer target ${target} -> ${res.status()}`).toContain(res.status());
    }
    const still = await page.request.get(BASE_URL + '/api/profile');
    expect(still.status()).toBe(200);
    await logout(page);
  });

  test('transferring classes preserves the class, roster and assignments under the new teacher', async ({ page }) => {
    const { csrfToken } = await login(page, 'delTeacherA');
    const res = await apiCall(page, 'POST', '/api/account/delete', {
      csrf: csrfToken,
      data: { confirm: 'DELETE', transferTo: 'e2e-teacher' }
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.transferredClasses).toBe(1);
    expect(body.transferredTo).toBe('e2e-teacher');
    // The deleted teacher's session no longer works.
    const after = await page.request.get(BASE_URL + '/api/profile');
    expect(after.status()).toBe(401);
    await logout(page);

    // New teacher sees the class with its student and assignment intact.
    const teacher = await login(page, 'teacher');
    const clsRes = await apiCall(page, 'GET', '/api/teacher/classes/e2e-del-class-a');
    expect(clsRes.status()).toBe(200);
    const detail = await clsRes.json();
    expect(detail.class.id).toBe('e2e-del-class-a');
    expect(detail.class.teacherId).toBe('e2e-teacher');
    expect(detail.students.map((s) => s.username)).toContain('e2e_student');
    expect(detail.assignments.some((a) => a.id === 'e2e-del-assignment-a')).toBe(true);
    await logout(page);

    // Removed account cannot sign in again.
    const relog = await page.request.post(BASE_URL + '/api/auth/login', {
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
      data: { username: ACCOUNTS.delTeacherA.username, password: PASSWORD }
    });
    expect(relog.status()).toBe(401);
  });

  test('explicit acknowledgement deletes taught classes and the account', async ({ page }) => {
    const { csrfToken } = await login(page, 'delTeacherB');
    const res = await apiCall(page, 'POST', '/api/account/delete', {
      csrf: csrfToken,
      data: { confirm: 'DELETE', acknowledgeImpact: true }
    });
    expect(res.status()).toBe(200);
    expect((await res.json()).ok).toBe(true);
    const after = await page.request.get(BASE_URL + '/api/profile');
    expect(after.status()).toBe(401);
    await logout(page);

    await login(page, 'teacher');
    const clsRes = await apiCall(page, 'GET', '/api/teacher/classes/e2e-del-class-b');
    expect(clsRes.status()).toBe(404);
    await logout(page);
  });

  test('a learner without taught classes can delete with just confirmation', async ({ page }) => {
    const { csrfToken } = await login(page, 'delSimple');
    const preview = await (await page.request.get(BASE_URL + '/api/account/delete')).json();
    expect(preview.impact.totalClasses).toBe(0);
    expect(preview.impact.taughtClasses).toEqual([]);
    const res = await apiCall(page, 'POST', '/api/account/delete', {
      csrf: csrfToken,
      data: { confirm: 'DELETE' }
    });
    expect(res.status()).toBe(200);
    expect((await page.request.get(BASE_URL + '/api/profile')).status()).toBe(401);
    await logout(page);
  });

  test('profile UI shows deletion impact and transfers classes before deleting', async ({ page }) => {
    const { csrfToken } = await login(page, 'delUiTeacher');
    expect(csrfToken).toBeTruthy();
    await page.goto(BASE_URL + '/profile', { waitUntil: 'domcontentloaded' });
    await page.locator('#deleteAccountBtn').click();
    const dialog = page.locator('#deleteDialog');
    await expect(dialog).toBeVisible();
    await expect(page.locator('#deleteSummary')).toContainText(/1 class/i);
    await expect(page.locator('#deleteSummary')).toContainText(/1 student/i);
    await expect(page.locator('#deleteSummary')).toContainText(/1 assignment/i);
    const select = page.locator('#deleteTransfer');
    await expect(select).toBeVisible();
    const options = await select.locator('option').evaluateAll((os) => os.map((o) => o.value));
    expect(options).toContain('e2e-teacher');
    expect(options[0]).toBe('');
    await select.selectOption('e2e-teacher');
    await page.locator('#deleteConfirmInput').fill('DELETE');
    await page.locator('#deleteConfirmBtn').click();
    await page.waitForURL((u) => u.pathname === '/');
    await logout(page);

    await login(page, 'teacher');
    const clsRes = await apiCall(page, 'GET', '/api/teacher/classes/e2e-del-ui-class');
    expect(clsRes.status()).toBe(200);
    expect((await clsRes.json()).class.teacherId).toBe('e2e-teacher');
    await logout(page);
  });
});
