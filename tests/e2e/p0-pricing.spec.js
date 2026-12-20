// P0 A5: pricing request controls (Request for 100 students, Request a call) have working handlers.
const { test, expect } = require('@playwright/test');
const { BASE_URL, login } = require('./support/helpers');

test.describe('P0 A5: pricing request CTAs', () => {
  test('pricing page loads with no JS errors and distinct institution option values', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE_URL + '/pricing', { waitUntil: 'networkidle' });
    expect(errors).toEqual([]);
    const values = await page.locator('#reqPlan option').evaluateAll((opts) => opts.map((o) => o.value));
    expect(new Set(values).size).toBe(values.length);
    expect(values).toEqual(['institution_100', 'institution_300', 'enterprise']);
    await expect(page.locator('[data-request="institution_100"]')).toContainText(/100 students/i);
    await expect(page.locator('[data-request="enterprise"]')).toContainText(/Request a call/i);
    await expect(page.locator('#requestForm')).toBeHidden();
    await expect(page.locator('#requestSignin')).toBeVisible();
  });

  test('guest clicking tier buttons scrolls to request section and focuses sign-in', async ({ page }) => {
    await page.goto(BASE_URL + '/pricing', { waitUntil: 'networkidle' });
    for (const sel of ['[data-request="institution_100"]', '[data-request="enterprise"]']) {
      await page.locator(sel).click();
      await expect(page.locator('#requestSignin')).toBeInViewport();
      await expect(page.locator('#requestSigninLink')).toBeFocused();
    }
  });

  test('signed-in learner: Request for 100 students, 300 students and Request a call preselect the right plan', async ({ page }) => {
    await login(page, 'paid');
    await page.goto(BASE_URL + '/pricing', { waitUntil: 'networkidle' });
    await expect(page.locator('#requestForm')).toBeVisible();
    await expect(page.locator('#requestSignin')).toBeHidden();
    await page.locator('[data-request="institution_100"]').click();
    await expect(page.locator('#reqPlan')).toHaveValue('institution_100');
    await expect(page.locator('#reqNote')).toHaveValue(/100 students/);
    await expect(page.locator('#reqPlanHint')).toContainText('100 seats');
    await page.locator('[data-request="institution_300"]').click();
    await expect(page.locator('#reqPlan')).toHaveValue('institution_300');
    await expect(page.locator('#reqNote')).toHaveValue(/300 students/);
    await expect(page.locator('#reqPlanHint')).toContainText('300 seats');
    await page.locator('[data-request="enterprise"]').click();
    await expect(page.locator('#reqPlan')).toHaveValue('enterprise');
    await expect(page.locator('#reqPlanHint')).toContainText(/Enterprise/i);
    await expect(page.locator('#reqSubmitBtn')).toBeVisible();
  });
});
