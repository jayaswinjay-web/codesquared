// P3 E2-E8 + SEO: editor accessibility states, default examples, share/download,
// no-JS notice, Open Graph/Twitter metadata, sitemap lastmod, canonical decision
// and /learn/jts review.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const {
  ROOT, BASE_URL, PLAYGROUND_URL, login, toLocalUrl
} = require('./support/helpers');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test.describe('P3 E2-E8: editor behaviour and accessibility', () => {
  test('E2/E3/E4: font buttons have real minus/accessible labels, runtime name and default example load', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/editor?lang=python', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#runtimeBadge')).toContainText('Pyodide');
    await expect(page.locator('#fontDownBtn')).toHaveAttribute('aria-label', /A\u2212.*Decrease editor font size/);
    await expect(page.locator('#fontUpBtn')).toHaveAttribute('aria-label', /A\+.*Increase editor font size/);
    expect(await page.locator('#fontDownBtn').innerText()).toContain('\u2212');
    // Default example is present and selected on first open.
    const pyVal = await page.locator('#editor').inputValue();
    expect(pyVal.trim().length).toBeGreaterThan(10);
    expect(await page.locator('#exampleSelect option').count()).toBeGreaterThanOrEqual(1);
    const selected = await page.locator('#exampleSelect').inputValue();
    expect(selected.length).toBeGreaterThan(0);

    // Missing ?lang falls back to JTS GO and still loads its default example.
    await page.goto(PLAYGROUND_URL + '/editor', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#runtimeBadge')).toContainText('JTS GO');
    expect((await page.locator('#editor').inputValue()).trim().length).toBeGreaterThan(5);
    await expect(page.locator('.lang-tab.active')).toHaveAttribute('data-lang', 'jts');
    // C shows its actual runtime name.
    await page.goto(PLAYGROUND_URL + '/editor?lang=c', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#runtimeBadge')).toContainText('Clang 22');
  });

  test('E5: selected language is visible with aria-selected and aria-current, and stays in sync', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/editor?lang=python', { waitUntil: 'domcontentloaded' });
    const pyTab = page.locator('.lang-tab[data-lang="python"]');
    await expect(pyTab).toHaveClass(/active/);
    await expect(pyTab).toHaveAttribute('aria-selected', 'true');
    await expect(pyTab).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#fileName')).toHaveText('main.py');
    await page.locator('.lang-tab[data-lang="go"]').click();
    const goTab = page.locator('.lang-tab[data-lang="go"]');
    await expect(goTab).toHaveClass(/active/);
    await expect(goTab).toHaveAttribute('aria-selected', 'true');
    await expect(goTab).toHaveAttribute('aria-current', 'true');
    await expect(pyTab).toHaveAttribute('aria-selected', 'false');
    expect(await pyTab.getAttribute('aria-current')).toBeNull();
    await expect(page.locator('#fileName')).toHaveText('main.go');
    await expect(page.locator('#runtimeBadge')).toContainText('Go');
  });

  test('E6: playground landing has one H1 and editor panes use headings', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/', { waitUntil: 'domcontentloaded' });
    const h1s = page.locator('h1');
    await expect(h1s).toHaveCount(1);
    await expect(h1s).toContainText('Pick a language');
    const headingLevels = await page.locator('h1,h2,h3,h4,h5,h6').evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
    expect(headingLevels[0]).toBe(1);
    expect(Math.max(...headingLevels)).toBeLessThanOrEqual(3);
    expect(headingLevels).toContain(2);
    expect(headingLevels).toContain(3);

    for (const url of [PLAYGROUND_URL + '/editor?lang=python', BASE_URL + '/playground?lang=python&embed=1']) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 2, name: 'Code editor' })).toHaveCount(1);
      await expect(page.locator('h2#terminalLabel')).toHaveText('Terminal');
      expect(await page.locator('.visual-pane .pane-label').evaluate((e) => e.tagName)).toBe('H2');
    }
  });

  test('E7: Share URL handles special characters safely, enforces a length limit and rejects bad hashes', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/editor?lang=python', { waitUntil: 'domcontentloaded' });
    const code = 'const msg = "h\u00e9llo \ud83d\ude00 <img src=x onerror=\\"window.__xss=1\\"> & = % + \' \\n";\nprint(msg)';
    await page.locator('#editor').fill(code);
    await page.locator('#shareBtn').click();
    const hash1 = await page.evaluate(() => location.hash);
    expect(hash1.length).toBeGreaterThan(10);
    expect(hash1.length).toBeLessThan(9000);
    expect(await page.evaluate(() => typeof window.__xss)).toBe('undefined');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#editor')).toHaveValue(code);
    await expect(page.locator('.lang-tab.active')).toHaveAttribute('data-lang', 'python');
    expect(await page.evaluate(() => typeof window.__xss)).toBe('undefined');
    expect(await page.locator('img[src="x"]').count()).toBe(0);

    // Oversized code is rejected without touching the hash.
    await page.goto(PLAYGROUND_URL + '/editor?lang=python', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { document.getElementById('editor').value = 'x'.repeat(7000); });
    await page.locator('#shareBtn').click();
    await expect(page.locator('#status')).toContainText(/too long/i);
    expect(await page.evaluate(() => location.hash)).toBe('');

    // Malformed / prototype-polluting hashes fall back safely to the default example.
    const badHashes = [
      Buffer.from(JSON.stringify({ lang: '__proto__', code: 'hello' })).toString('base64'),
      Buffer.from(JSON.stringify({ lang: 'python', code: 123 })).toString('base64'),
      Buffer.from('<img src=x onerror=window.__xss=1>').toString('base64'),
      'A'.repeat(20000)
    ];
    for (const bad of badHashes) {
      await page.goto(PLAYGROUND_URL + '/editor#' + bad, { waitUntil: 'domcontentloaded' });
      expect(await page.evaluate(() => typeof window.__xss)).toBe('undefined');
      expect((await page.locator('#editor').inputValue()).trim().length).toBeGreaterThan(5);
      await expect(page.locator('#langNotice')).toBeVisible();
    }
  });

  test('E7: Download uses the right filename and extension for each language', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/editor', { waitUntil: 'domcontentloaded' });
    let [download] = await Promise.all([page.waitForEvent('download'), page.locator('#downloadBtn').click()]);
    expect(download.suggestedFilename()).toBe('main.jts');

    await page.goto(PLAYGROUND_URL + '/editor?lang=python', { waitUntil: 'domcontentloaded' });
    [download] = await Promise.all([page.waitForEvent('download'), page.locator('#downloadBtn').click()]);
    expect(download.suggestedFilename()).toBe('main.py');

    await page.goto(PLAYGROUND_URL + '/editor?lang=java', { waitUntil: 'domcontentloaded' });
    await page.locator('#editor').fill('public class HelloWorld { public static void main(String[] a) {} }');
    [download] = await Promise.all([page.waitForEvent('download'), page.locator('#downloadBtn').click()]);
    expect(download.suggestedFilename()).toBe('HelloWorld.java');
  });

  test('E8: no-JS notice is hidden when JavaScript runs and shown when it is disabled', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    for (const url of [PLAYGROUND_URL + '/editor?lang=jts', BASE_URL + '/playground?lang=jts&embed=1']) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).not.toContainText('This playground needs JavaScript and WebAssembly');
    }
    await context.close();
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const noJsPage = await noJs.newPage();
    await noJsPage.goto(PLAYGROUND_URL + '/editor', { waitUntil: 'domcontentloaded' });
    await expect(noJsPage.locator('noscript')).toHaveCount(1);
    expect(await noJsPage.locator('noscript').textContent()).toContain('This playground needs JavaScript and WebAssembly');
    await noJs.close();
  });

  test('keyboard-only use of the editor can run code and type indentation', async ({ page }) => {
    await page.goto(PLAYGROUND_URL + '/editor?lang=jts', { waitUntil: 'domcontentloaded' });
    // First Tab focuses the skip link.
    await page.keyboard.press('Tab');
    await expect(page.locator('body')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement && document.activeElement.className)).toContain('skip-link');
    // Focus editor, type a runnable program and run with Ctrl+Enter.
    await page.locator('#editor').focus();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('say("Keyboard works")');
    await page.keyboard.press('Control+Enter');
    await expect(page.locator('#output')).toContainText('Keyboard works', { timeout: 10000 });
    // Tab inside the editor inserts spaces (does not trap focus on another element).
    const before = await page.locator('#editor').inputValue();
    await page.keyboard.press('Tab');
    const after = await page.locator('#editor').inputValue();
    expect(after.length).toBe(before.length + 4);
    // Run button is keyboard operable.
    await page.locator('#editor').fill('say("Button works")');
    await page.locator('#runBtn').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#output')).toContainText('Button works', { timeout: 10000 });
  });
});

test.describe('P3 SEO: images, twitter cards, lastmod, canonical and /learn/jts', () => {
  test('Open Graph image and Twitter summary_large_image are present and resolve on both sites', async ({ request, page }) => {
    const mainPages = ['/', '/pricing', '/about', '/privacy', '/terms', '/contact', '/login', '/leaderboard'];
    for (const route of mainPages) {
      await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded' });
      const meta = await page.evaluate(() => ({
        ogImage: document.querySelector('meta[property="og:image"]')?.content || '',
        twitterCard: document.querySelector('meta[name="twitter:card"]')?.content || '',
        twitterTitle: document.querySelector('meta[name="twitter:title"]')?.content || '',
        twitterDesc: document.querySelector('meta[name="twitter:description"]')?.content || ''
      }));
      expect(meta.ogImage, `${route} og:image`).toBe('https://codesquared.pages.dev/og-image.png');
      expect(meta.twitterCard, `${route} twitter:card`).toBe('summary_large_image');
      expect(meta.twitterTitle.length, `${route} twitter:title`).toBeGreaterThan(3);
      expect(meta.twitterDesc.length, `${route} twitter:description`).toBeGreaterThan(10);
    }
    const img = await request.get(BASE_URL + '/og-image.png');
    expect(img.status()).toBe(200);
    expect(img.headers()['content-type']).toContain('image/png');
    expect((await img.body()).length).toBeGreaterThan(5000);

    for (const route of ['/', '/editor']) {
      await page.goto(PLAYGROUND_URL + route, { waitUntil: 'domcontentloaded' });
      const meta = await page.evaluate(() => ({
        ogImage: document.querySelector('meta[property="og:image"]')?.content || '',
        twitterCard: document.querySelector('meta[name="twitter:card"]')?.content || ''
      }));
      expect(meta.ogImage, `playground ${route} og:image`).toBe('https://playgroundofcodesquared.pages.dev/og-image.png');
      expect(meta.twitterCard, `playground ${route} twitter:card`).toBe('summary_large_image');
    }
    const pgImg = await request.get(PLAYGROUND_URL + '/og-image.png');
    expect(pgImg.status()).toBe(200);
    expect(pgImg.headers()['content-type']).toContain('image/png');
  });

  test('both sitemaps include lastmod dates and playground editors use per-language canonicals', async ({ request, page }) => {
    for (const [origin, base] of [['https://codesquared.pages.dev', BASE_URL], ['https://playgroundofcodesquared.pages.dev', PLAYGROUND_URL]]) {
      const res = await request.get(base + '/sitemap.xml');
      expect(res.status()).toBe(200);
      const xml = await res.text();
      const urls = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
      expect(urls.length).toBeGreaterThan(5);
      for (const block of urls) {
        expect(block, origin).toMatch(/<loc>[^<]+<\/loc>/);
        expect(block, origin).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
      }
    }
    for (const lang of ['python', 'go', 'jts']) {
      await page.goto(PLAYGROUND_URL + '/editor/' + lang + '/', { waitUntil: 'domcontentloaded' });
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toBe('https://playgroundofcodesquared.pages.dev/editor/' + lang + '/');
      const ogUrl = await page.locator('meta[property="og:url"]').getAttribute('content');
      expect(ogUrl).toBe(canonical);
      await expect(page.locator('.lang-tab[data-lang="' + lang + '"]')).toHaveAttribute('aria-selected', 'true');
    }
    const seo = read('docs/SEO.md');
    expect(seo).toMatch(/per-language canonical|canonical decision/i);
    expect(seo).toContain('/learn/jts');
  });

  test('/learn/jts is reviewed, gated, and lists its 20 lessons', async ({ page, request }) => {
    const guest = await request.get(BASE_URL + '/learn/jts', { maxRedirects: 0 });
    expect(guest.status()).toBe(302);
    await login(page, 'paid');
    await page.goto(BASE_URL + '/learn/jts', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/JTS GO/i);
    const body = await page.locator('body').innerText();
    expect(body).toMatch(/JTS GO/i);
    expect(body).toMatch(/separate from Go|own (?:built-in |teaching |scripting )?language/i);
    const lessonLinks = await page.locator('a[href^="/learn/jts/lesson-"]').count();
    expect(lessonLinks).toBeGreaterThanOrEqual(20);
  });
});

test.describe('P3 reduced motion', () => {
  test('prefers-reduced-motion disables transitions/animations and smooth scroll on both sites', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const home = await page.evaluate(() => {
      const btn = document.querySelector('.btn-primary-link');
      const cs = getComputedStyle(btn);
      return { duration: cs.transitionDuration, scroll: getComputedStyle(document.documentElement).scrollBehavior };
    });
    expect(home.duration.split(',').every((d) => parseFloat(d) <= 0.01)).toBe(true);
    expect(home.scroll).toBe('auto');
    await page.goto(PLAYGROUND_URL + '/', { waitUntil: 'domcontentloaded' });
    const pg = await page.evaluate(() => {
      const card = document.querySelector('.lang-card');
      const cs = getComputedStyle(card);
      return { duration: cs.transitionDuration, scroll: getComputedStyle(document.documentElement).scrollBehavior };
    });
    expect(pg.duration.split(',').every((d) => parseFloat(d) <= 0.01)).toBe(true);
    expect(pg.scroll).toBe('auto');
  });
});
