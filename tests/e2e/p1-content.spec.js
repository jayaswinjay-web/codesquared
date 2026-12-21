// P1 B1/B2/B3/B5/C1/C4/C5: single-source content, sitemap/robots, real 404s,
// guest-vs-account copy, student verification design and plan consistency.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test, expect } = require('@playwright/test');
const {
  ROOT, BASE_URL, PLAYGROUND_URL, SUPPORTED_LANGS, login
} = require('./support/helpers');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readJson(rel) {
  return JSON.parse(read(rel));
}

function runBuildCheck(script) {
  const python = process.env.PYTHON || 'python';
  const res = spawnSync(python, ['-X', 'utf8', script, '--check'], { cwd: ROOT, encoding: 'utf8' });
  expect(res.status, `${script} --check failed:\n${res.stdout || ''}${res.stderr || ''}`).toBe(0);
}

test.describe('P1 B1: home and learn derive from one data source', () => {
  test('build --check scripts pass for home, static pages, lessons and pricing', () => {
    test.setTimeout(60000);
    runBuildCheck('tools/build_home.py');
    runBuildCheck('tools/build_static.py');
    runBuildCheck('tools/build_lessons.py');
    runBuildCheck('tools/build_pricing.py');
  });

  test('home shows every language and track from data with matching counts', async ({ page }) => {
    const langs = readJson('data/languages.json');
    const tracks = readJson('data/tracks.json');
    const lessons = readJson('data/lessons.json');
    const problems = readJson('data/problems.json');

    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/\b8 languages\b/i);
    expect(text).not.toMatch(/120 lessons|6 learning tracks|Six structured tracks|Eight languages, one workspace/i);

    const langCards = page.locator('#languages .lang-card');
    await expect(langCards).toHaveCount(langs.length);
    const langHrefs = await langCards.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    for (const lang of langs) expect(langHrefs).toContain(lang.editor);
    // Accessible names are unique per language and include visible card text.
    const langInfo = await langCards.evaluateAll((els) => els.map((e) => ({
      href: e.getAttribute('href'),
      name: (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim()
    })));
    expect(new Set(langInfo.map((x) => x.name)).size).toBe(langs.length);
    for (const lang of langs) {
      const card = langInfo.find((x) => x.href === lang.editor);
      expect(card, `language card ${lang.key}`).toBeTruthy();
      expect(card.name).toContain(lang.label);
      expect(card.name).toMatch(/Open editor/i);
    }
    expect(text).toMatch(new RegExp(`${langs.length}\\s+languages, frameworks and runtimes`, 'i'));

    const trackCards = page.locator('#tracks .track-card');
    await expect(trackCards).toHaveCount(tracks.length);
    for (const track of tracks) {
      const card = page.locator(`#tracks .track-card[data-track="${track.id}"]`);
      await expect(card, `track card for ${track.id}`).toHaveCount(1);
      await expect(card).toHaveAttribute('href', `/learn/${track.id}`);
      await expect(card.locator('h3')).toHaveText(track.name);
    }
    const trackHrefs = await trackCards.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(trackHrefs).toContain('/learn/data-structures');
    expect(trackHrefs).toContain('/learn/algorithms');
    expect(trackHrefs.every((h) => h.startsWith('/learn/'))).toBe(true);
    await expect(page.locator('#tracks .track-card .track-cta').first()).toContainText('Start track');

    const stats = await page.locator('.hero-stats').innerText();
    expect(stats).toContain(String(problems.length));
    expect(stats).toContain(String(lessons.length));
    expect(stats).toContain(String(tracks.length));
    expect(stats).toContain(String(langs.length));
    expect(text).toContain(`View all ${problems.length} problems`);
    expect(text).toMatch(new RegExp(`${lessons.length} full lessons across ${tracks.length} courses`, 'i'));
  });

  test('learn page lists the 10 tracks from data and the real lesson count', async ({ page }) => {
    const tracks = readJson('data/tracks.json');
    const lessons = readJson('data/lessons.json');
    await login(page, 'india');
    await page.goto(BASE_URL + '/learn', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.track-card')).toHaveCount(tracks.length);
    for (const track of tracks) {
      const card = page.locator(`.track-card[data-track="${track.id}"]`);
      await expect(card, `learn track ${track.id}`).toHaveCount(1);
      await expect(card.locator('h3')).toHaveText(track.name);
      await expect(card.locator(`a[href="/learn/${track.id}"]`)).toHaveCount(1);
      await expect(card.locator(`a[href="/learn/${track.id}/lesson-1"]`)).toHaveCount(1);
    }
    await expect(page.locator('#lessonCount')).toHaveText(String(lessons.length));
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/C\+\+ and STL|C Programming|Java Fundamentals/);
    expect(body).not.toMatch(/\b8 languages\b/i);
    await page.waitForFunction(() => document.querySelectorAll('#lessonList .lesson-item').length > 0);
    const summary = await page.locator('#lessonSummary').innerText();
    expect(summary).toContain(String(lessons.length));
  });
});

test.describe('P1 B2/B3: sitemap, robots and language URLs are consistent', () => {
  function parseLocs(xml) {
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  }

  test('main sitemap only lists public guest-accessible pages with HTTP 200', async ({ request }) => {
    test.setTimeout(60000);
    const res = await request.get(BASE_URL + '/sitemap.xml');
    expect(res.status()).toBe(200);
    const xml = await res.text();
    const locs = parseLocs(xml);
    expect(locs.length).toBeGreaterThanOrEqual(10);
    for (const loc of locs) {
      expect(loc.startsWith('https://codesquared.pages.dev/')).toBe(true);
      const pathname = new URL(loc).pathname;
      expect(pathname, 'gated/redirecting routes must not be in the sitemap').not.toMatch(/^\/(learn|practice|problem|playground)(\/|$)/);
      const target = BASE_URL + pathname;
      const r = await request.get(target, { maxRedirects: 0 });
      expect(r.status(), `${loc} (${target})`).toBe(200);
      expect(await r.text()).toContain('CODE SQUARED');
    }
  });

  test('robots.txt does not block sitemap URLs and disallows gated areas', async ({ request }) => {
    const res = await request.get(BASE_URL + '/robots.txt');
    expect(res.status()).toBe(200);
    const robots = await res.text();
    const disallows = [...robots.matchAll(/^Disallow:\s*(\S+)/gim)].map((m) => m[1]);
    const sitemapRes = await request.get(BASE_URL + '/sitemap.xml');
    const paths = parseLocs(await sitemapRes.text()).map((u) => new URL(u).pathname);
    for (const p of paths) {
      for (const rule of disallows) {
        expect(p.startsWith(rule), `robots rule ${rule} blocks sitemap URL ${p}`).toBe(false);
      }
    }
    for (const gated of ['/practice', '/learn', '/problem', '/batches', '/awards', '/data/', '/playground']) {
      expect(disallows.some((rule) => rule === gated || rule === gated.replace(/\/$/, '') || gated.startsWith(rule)), `robots should disallow ${gated}`).toBe(true);
    }
    expect(robots).toContain('Sitemap: https://codesquared.pages.dev/sitemap.xml');
  });

  test('playground sitemap has no BOM, lists all languages and every URL returns 200', async ({ request }) => {
    test.setTimeout(60000);
    const res = await request.get(PLAYGROUND_URL + '/sitemap.xml');
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml.charCodeAt(0)).not.toBe(0xFEFF);
    const locs = parseLocs(xml);
    expect(locs).toContain('https://playgroundofcodesquared.pages.dev/');
    expect(locs).toContain('https://playgroundofcodesquared.pages.dev/editor');
    for (const key of SUPPORTED_LANGS) {
      expect(locs).toContain(`https://playgroundofcodesquared.pages.dev/editor/${key}/`);
    }
    for (const loc of locs) {
      const local = loc.replace('https://playgroundofcodesquared.pages.dev', PLAYGROUND_URL);
      const r = await request.get(local, { maxRedirects: 0 });
      expect(r.status(), `${loc}`).toBe(200);
    }
    const robots = await (await request.get(PLAYGROUND_URL + '/robots.txt')).text();
    expect(robots).toContain('Sitemap: https://playgroundofcodesquared.pages.dev/sitemap.xml');
    expect(robots).not.toMatch(/^Disallow:\s*\/\s*$/m);
  });

  test('public nav/footer exposes contests, interview, challenges, games and community', async ({ page }) => {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const footer = page.locator('footer.site-footer');
    for (const route of ['/contests', '/interview', '/challenges', '/games', '/community']) {
      await expect(footer.locator(`a[href="${route}"]`), `footer link ${route}`).toHaveCount(1);
    }
  });
});

test.describe('P1 B5: real branded 404 pages', () => {
  test('main site returns HTTP 404 with branded content', async ({ request, page }) => {
    const res = await request.get(BASE_URL + '/definitely-not-a-real-page-xyz', { maxRedirects: 0 });
    expect(res.status()).toBe(404);
    expect(res.headers()['content-type']).toContain('text/html');
    await page.goto(BASE_URL + '/definitely-not-a-real-page-xyz', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/404|not found/i);
    await expect(page.locator('body')).toContainText('CODE SQUARED');
    await expect(page.locator('a[href="/"]').first()).toBeVisible();
  });

  test('playground returns HTTP 404 with branded content and a way back to the editor', async ({ request, page }) => {
    const res = await request.get(PLAYGROUND_URL + '/definitely-not-a-real-page-xyz', { maxRedirects: 0 });
    expect(res.status()).toBe(404);
    expect(res.headers()['content-type']).toContain('text/html');
    const body = await res.text();
    expect(body).toContain('CODE SQUARED');
    await page.goto(PLAYGROUND_URL + '/definitely-not-a-real-page-xyz', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/404|not found/i);
    await expect(page.locator('a[href="/editor"]').first()).toBeVisible();
  });
});

test.describe('P1 C1/C4: verification design and guest vs account capabilities', () => {
  test('student verification design exists and uses no email attachments', () => {
    const doc = read('docs/STUDENT_VERIFICATION.md');
    expect(doc).toMatch(/student id/i);
    expect(doc).toMatch(/email attachment/i);
    expect(doc).toMatch(/upload/i);
    expect(doc).toMatch(/manual review/i);
    expect(doc).toMatch(/retention/i);
    const plans = read('data/plans.json');
    expect(plans).not.toMatch(/send it with your request/i);
    expect(plans).toMatch(/secure|upload|verification flow/i);
  });

  test('guest vs account capabilities and separate playground origin are stated in UI and docs', async ({ page }) => {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const home = await page.locator('body').innerText();
    expect(home).toMatch(/compiler works without an account/i);
    expect(home).toMatch(/require a free account|need a free account|require an account/i);
    expect(home).toMatch(/playground origin|separate origin|separate site/i);

    await page.goto(BASE_URL + '/login', { waitUntil: 'domcontentloaded' });
    const loginText = await page.locator('body').innerText();
    expect(loginText).toMatch(/compiler works without an account/i);
    expect(loginText).toMatch(/separate site|separate origin/i);

    await login(page, 'india');
    await page.goto(BASE_URL + '/learn', { waitUntil: 'domcontentloaded' });
    const learnText = await page.locator('body').innerText();
    expect(learnText).toMatch(/compiler works without an account|without an account/i);
    expect(learnText).toMatch(/separate origin|separate site/i);

    const arch = read('docs/ARCHITECTURE.md');
    expect(arch).toMatch(/playgroundofcodesquared\.pages\.dev/);
    expect(arch).toMatch(/separate origin|do not share/i);
    expect(arch).toMatch(/without an account/i);
  });
});

test.describe('P1 C5: plan features are consistent everywhere', () => {
  test('API plans match data/plans.json and include auto-join and audit log for institutions', async ({ request }) => {
    const data = readJson('data/plans.json');
    const counts = {
      langs: readJson('data/languages.json').length,
      problems: readJson('data/problems.json').length,
      lessons: readJson('data/lessons.json').length,
      tracks: readJson('data/tracks.json').length
    };
    function renderTokens(text) {
      return String(text)
        .replace(/\{lang_count\}/g, String(counts.langs))
        .replace(/\{problem_count\}/g, String(counts.problems))
        .replace(/\{lesson_count\}/g, String(counts.lessons))
        .replace(/\{track_count\}/g, String(counts.tracks));
    }
    const byId = {};
    for (const p of data.plans) byId[p.id] = p;
    for (const p of data.institutions) byId[p.id] = p;
    const order = ['free', 'single_user', 'student_india', 'institution_100', 'institution_300', 'enterprise'];
    const res = await request.get(BASE_URL + '/api/plans');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.plans.map((p) => p.id)).toEqual(order);
    for (const id of order) {
      const apiPlan = body.plans.find((p) => p.id === id);
      expect(apiPlan.name).toBe(renderTokens(byId[id].name));
      expect(apiPlan.price).toBe(renderTokens(byId[id].price));
      expect(apiPlan.period).toBe(renderTokens(byId[id].period));
      expect(apiPlan.tagline).toBe(renderTokens(byId[id].tagline));
      const expected = data.matrix
        .filter((row) => row.card && row[id] !== 'Not included')
        .map((row) => renderTokens(row[id] === 'Included' ? row.feature : `${row.feature}: ${row[id]}`));
      expect(apiPlan.features, `features for ${id}`).toEqual(expected);
    }
    for (const id of ['institution_100', 'institution_300', 'enterprise']) {
      const feats = body.plans.find((p) => p.id === id).features.join(' | ');
      expect(feats).toMatch(/Email domain auto-join/i);
      expect(feats).toMatch(/Audit log/i);
    }
    expect(body.plans.find((p) => p.id === 'institution_100').features.join(' | ')).not.toMatch(/8 languages|120 lessons/i);
  });

  test('pricing page cards, comparison table and FAQ mention auto-join and audit log', async ({ page }) => {
    const langs = readJson('data/languages.json');
    await page.goto(BASE_URL + '/pricing', { waitUntil: 'domcontentloaded' });
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/all eight languages|\b8 languages\b/i);
    expect(text).toContain(`browser compiler for ${langs.length} languages, frameworks and runtimes`);
    const inst100 = page.locator('#plan-institution_100');
    await expect(inst100).toContainText('Email domain auto-join for your college');
    await expect(inst100).toContainText('Audit log: Institution events');
    const ent = page.locator('#plan-enterprise');
    await expect(ent).toContainText('Email domain auto-join for your college');
    await expect(ent).toContainText('Audit log: Platform and institution events');
    // Comparison table still lists every matrix row, including the two newly added card rows.
    const table = page.locator('#compare table');
    await expect(table).toContainText('Email domain auto-join for your college');
    await expect(table).toContainText('Audit log');
    // The student India FAQ describes the non-email verification flow.
    const faq = page.locator('#pricingFaqTitle').locator('xpath=..');
    await expect(faq).toContainText(/manual review|verification flow/i);
    await expect(faq).not.toContainText(/send it with your request/i);
  });
});
