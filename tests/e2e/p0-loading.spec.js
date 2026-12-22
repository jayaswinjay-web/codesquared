// P0 A2: homepage problem preview and leaderboard loading, error, timeout, retry and empty states.
const { test, expect } = require('@playwright/test');
const { BASE_URL, login } = require('./support/helpers');

test.describe('P0 A2: homepage problem preview', () => {
  test('guest sees real problems without signing in', async ({ page }) => {
    const response = await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    expect(response.status()).toBe(200);
    await expect(page.locator('#homeProblemRows a[href^="/practice/"]').first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator('#homeProblemRows')).not.toContainText('Problems could not be loaded');
    await expect(page.locator('#homeProblemRetry')).toBeHidden();
  });

  test('public preview exposes list metadata only and full problem data stays gated', async ({ request }) => {
    const preview = await request.get(BASE_URL + '/api/preview/problems');
    expect(preview.status()).toBe(200);
    const list = await preview.json();
    expect(Array.isArray(list)).toBe(true);
    expect(list.length).toBe(200);
    for (const p of list) {
      expect(Object.keys(p).sort()).toEqual(['difficulty', 'id', 'supportedLanguages', 'title', 'topics']);
      expect(p).not.toHaveProperty('statement');
      expect(p).not.toHaveProperty('tests');
      expect(p).not.toHaveProperty('starterCode');
    }
    const full = await request.get(BASE_URL + '/data/problems.json');
    expect(full.status()).toBe(401);
  });

  test('guest sees daily and weekly problems on Compete', async ({ page }) => {
    await page.goto(BASE_URL + '/compete', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#dailyBody a[href^="/practice/"]').first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator('#dailyBody')).not.toContainText('Could not load problems');
    await expect(page.locator('#weeklyBody')).toContainText('Sign in to enter');
    await expect(page.locator('#weeklyBody a[href^="/practice/"]').first()).toBeVisible();
    await expect(page.locator('#weeklyBody')).not.toContainText('Could not load problems');
  });

  test('server-rendered skeleton and noscript fallback exist before JS loads', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    expect(await page.locator('#homeProblemRows .skeleton-row').count()).toBeGreaterThanOrEqual(3);
    expect(await page.locator('#homeProblemRows .skeleton-line').count()).toBeGreaterThanOrEqual(12);
    const bodyText = await page.locator('#homeProblemRows').innerText();
    expect(bodyText).not.toMatch(/Loading/i);
    const fallback = page.getByRole('link', { name: 'Open the full practice list' });
    await expect(fallback).toBeVisible();
    await context.close();
  });

  test('failed load shows an error and Retry loads real problems', async ({ page }) => {
    await page.route('**/api/preview/problems', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' }));
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#homeProblemRows')).toContainText('Problems could not be loaded', { timeout: 8000 });
    const retry = page.locator('#homeProblemRetry');
    await expect(retry).toBeVisible();
    await expect(page.locator('#homeProblemRows .skeleton-row')).toHaveCount(0);
    await page.unroute('**/api/preview/problems');
    await retry.click();
    await expect(page.locator('#homeProblemRows tr')).not.toHaveCount(0);
    await expect(page.locator('#homeProblemRows')).not.toContainText('Problems could not be loaded');
    await expect(page.locator('#homeProblemRows a[href^="/practice/"]').first()).toBeVisible();
    await expect(retry).toBeHidden();
  });

  test('slow load times out, shows error and Retry works', async ({ page }) => {
    await login(page, 'paid');
    let slow = true;
    await page.route('**/api/preview/problems', async (route) => {
      if (!slow) return route.continue();
      await new Promise((r) => setTimeout(r, 9000));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }).catch(() => {});
    });
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#homeProblemRows')).toContainText('timed out', { timeout: 9000 });
    await expect(page.locator('#homeProblemRetry')).toBeVisible();
    slow = false;
    await page.locator('#homeProblemRetry').click();
    await expect(page.locator('#homeProblemRows a[href^="/practice/"]').first()).toBeVisible();
  });

  test('empty dataset shows an explicit empty state, not Loading', async ({ page }) => {
    await login(page, 'paid');
    await page.route('**/api/preview/problems', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#homeProblemRows')).toContainText('No problems are published yet', { timeout: 8000 });
    await expect(page.locator('#homeProblemRows')).not.toContainText('Loading');
    await expect(page.locator('#homeProblemRows .skeleton-row')).toHaveCount(0);
  });
});

test.describe('P0 A2: leaderboard', () => {
  test('server-rendered skeleton exists with JS disabled', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(BASE_URL + '/leaderboard', { waitUntil: 'domcontentloaded' });
    expect(await page.locator('#lbRows .skeleton-row').count()).toBeGreaterThanOrEqual(3);
    expect(await page.locator('#lbRows .skeleton-line').count()).toBeGreaterThanOrEqual(12);
    expect(await page.locator('#lbRows').innerText()).not.toMatch(/Loading/i);
    await context.close();
  });

  test('failed load shows status, error state and working Retry', async ({ page }) => {
    await page.route('**/api/leaderboard', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false,"error":"Leaderboard temporarily unavailable"}' }));
    await page.goto(BASE_URL + '/leaderboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#lbStatus')).toContainText('Could not load the leaderboard', { timeout: 8000 });
    await expect(page.locator('#lbStatus')).toContainText('temporarily unavailable');
    const retry = page.locator('#lbRetry');
    await expect(retry).toBeVisible();
    await expect(page.locator('#lbRows')).toContainText('Leaderboard unavailable');
    await page.unroute('**/api/leaderboard');
    await retry.click();
    await expect(page.locator('#lbRows')).toContainText('E2E Student', { timeout: 8000 });
    await expect(page.locator('#lbStatus')).toContainText('ranked');
    await expect(retry).toBeHidden();
  });

  test('slow load times out and offers Retry', async ({ page }) => {
    let slow = true;
    await page.route('**/api/leaderboard', async (route) => {
      if (!slow) return route.continue();
      await new Promise((r) => setTimeout(r, 9000));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"rankingAvailable":true,"leaderboard":[]}' }).catch(() => {});
    });
    await page.goto(BASE_URL + '/leaderboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#lbStatus')).toContainText('timed out', { timeout: 9000 });
    await expect(page.locator('#lbRetry')).toBeVisible();
    await expect(page.locator('#lbRows .skeleton-row')).toHaveCount(0);
    slow = false;
    await page.locator('#lbRetry').click();
    await expect(page.locator('#lbRows')).toContainText('E2E Student', { timeout: 8000 });
  });

  test('empty leaderboard shows an explicit empty state, not Loading', async ({ page }) => {
    await page.route('**/api/leaderboard', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"rankingAvailable":true,"leaderboard":[]}' }));
    await page.goto(BASE_URL + '/leaderboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#lbStatus')).toContainText('No verified solves yet', { timeout: 8000 });
    await expect(page.locator('#lbRows')).toContainText('No entries yet');
    await expect(page.locator('#lbRows .skeleton-row')).toHaveCount(0);
  });
});
