// P3 accessibility: axe-core scan of every page template at desktop (1280) and mobile (375) widths.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { BASE_URL, PLAYGROUND_URL, login, logout } = require('./support/helpers');

async function runAxe(page, label) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations.map((v) => {
    const targets = v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ');
    return `${label} -> ${v.id} [${v.impact}] (${v.nodes.length}): ${targets}`;
  });
}

async function scanRoutes(page, routes, base = BASE_URL, waitMs = 250) {
  const problems = [];
  for (const route of routes) {
    await page.goto(base + route, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(waitMs);
    problems.push(...await runAxe(page, `${base === BASE_URL ? 'main' : 'playground'}${route}`));
  }
  return problems;
}

test.describe('P3 accessibility: axe scans', () => {
  test('public main-site pages have no axe violations', async ({ page }) => {
    test.setTimeout(180000);
    const routes = ['/', '/pricing', '/about', '/privacy', '/terms', '/contact', '/leaderboard',
      '/contests', '/compete', '/interview', '/challenges', '/games', '/community', '/verify', '/login', '/register',
      '/definitely-not-a-real-page'];
    const problems = await scanRoutes(page, routes);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  test('learner account pages have no axe violations', async ({ page }) => {
    test.setTimeout(180000);
    await login(page, 'paid');
    const routes = ['/practice', '/practice/p001', '/learn', '/learn/python-basics', '/learn/python-basics/lesson-1',
      '/learn/jts', '/profile', '/account', '/dashboard', '/student', '/subscription', '/institution',
      '/batches', '/awards', '/certificate', '/assessments'];
    const problems = await scanRoutes(page, routes, BASE_URL, 450);
    expect(problems, problems.join('\n')).toEqual([]);
    await logout(page);
  });

  test('admin and staff panels have no axe violations', async ({ browser, page }) => {
    test.setTimeout(180000);
    const viewport = page.viewportSize();
    await login(page, 'orgAdmin');
    let problems = await scanRoutes(page, ['/admin', '/institution', '/batches', '/assessments'], BASE_URL, 500);
    const ctx = await browser.newContext({ viewport });
    const adminPage = await ctx.newPage();
    await login(adminPage, 'superadmin');
    problems = problems.concat(await scanRoutes(adminPage, ['/admin', '/admin#messages'], BASE_URL, 500));
    await ctx.close();
    expect(problems, problems.join('\n')).toEqual([]);
  });

  test('playground landing, editor and 404 have no axe violations', async ({ page }) => {
    test.setTimeout(120000);
    const problems = await scanRoutes(page, ['/', '/editor?lang=python', '/definitely-not-a-real-page'], PLAYGROUND_URL, 350);
    expect(problems, problems.join('\n')).toEqual([]);
  });
});
