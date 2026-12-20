// P3 visual evidence: desktop 1280 and mobile 375 screenshots plus horizontal-overflow checks.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { ROOT, BASE_URL, PLAYGROUND_URL, login, logout } = require('./support/helpers');

const SHOT_DIR = path.join(ROOT, 'docs', 'screenshots');

test.describe('P3 visual screenshots and responsive overflow', () => {
  test('capture main-site screenshots and verify no horizontal overflow', async ({ page }, testInfo) => {
    test.setTimeout(180000);
    const project = testInfo.project.name; // desktop or mobile
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const publicPages = [['home', '/'], ['pricing', '/pricing'], ['about', '/about'], ['privacy', '/privacy'], ['terms', '/terms'], ['login', '/login'], ['contact', '/contact']];
    for (const [name, route] of publicPages) {
      await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      expect(overflow.sw, `${project} ${route} horizontal overflow`).toBeLessThanOrEqual(overflow.iw + 1);
      await page.screenshot({ path: path.join(SHOT_DIR, `${project}-${name}.png`), fullPage: false });
    }
    await login(page, 'paid');
    for (const [name, route] of [['learn', '/learn'], ['practice', '/practice'], ['profile', '/profile']]) {
      await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      expect(overflow.sw, `${project} ${route} horizontal overflow`).toBeLessThanOrEqual(overflow.iw + 1);
      await page.screenshot({ path: path.join(SHOT_DIR, `${project}-${name}.png`), fullPage: false });
    }
    await logout(page);
    for (const [name, route] of [['playground-home', '/'], ['playground-editor', '/editor?lang=python']]) {
      await page.goto(PLAYGROUND_URL + route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(350);
      const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      expect(overflow.sw, `${project} playground${route} horizontal overflow`).toBeLessThanOrEqual(overflow.iw + 1);
      await page.screenshot({ path: path.join(SHOT_DIR, `${project}-${name}.png`), fullPage: false });
    }
    for (const name of ['home', 'pricing', 'learn', 'profile', 'playground-home', 'playground-editor']) {
      const file = path.join(SHOT_DIR, `${project}-${name}.png`);
      expect(fs.existsSync(file), `${file} exists`).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(10000);
    }
  });
});
