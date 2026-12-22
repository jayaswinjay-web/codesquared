// P2 D2-D9, D11-D14: content, pricing copy, spelling, brand, language labels,
// link names, legal placeholders and run-together text.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const {
  ROOT, BASE_URL, PLAYGROUND_URL, login, toLocalUrl
} = require('./support/helpers');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function readJson(rel) {
  return JSON.parse(read(rel));
}

function walk(dir, filter, out = []) {
  const skip = new Set(['node_modules', '.git', '.wrangler', 'vendor', 'report', 'test-results', 'tools', 'tests', '__pycache__']);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
  }
  return out;
}

function visibleHtmlText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BRITISH = [
  /\bpractis(?:e|es|ed|ing)\b/i,
  /\bhonour(?:s|ed|ing)?\b/i,
  /\blabell(?:ed|ing)\b/i,
  /\blicence\b/i,
  /\binitialis(?:e|es|ed|ing|ation)\b/i,
  /\bbehaviour(?:s)?\b/i,
  /\bcolours?\b/i,
  /\bfavourite\b/i,
  /\bcentres?\b/i,
  /\brecognis(?:e|es|ed|ing)\b/i,
  /\banalys(?:e|es|ed|ing)\b/i,
  /\bmemoris(?:e|es|ed|ing|ation)\b/i,
  /\boptimis(?:e|es|ed|ing|ation)\b/i,
  /\bsummaris(?:e|es|ed|ing)\b/i,
  /\bnormalis(?:e|es|ed|ing|ation)\b/i,
  /\bminimis(?:e|es|ed|ing)\b/i,
  /\bauthoris(?:e|es|ed|ing)\b/i,
  /\bcancelled\b/i
];

test.describe('P2 D2-D5: pricing copy, seats, FAQ and hero stats', () => {
  test('pricing uses students consistently, no Cancel anytime, no $0 forever, no stale seats row', async ({ page }) => {
    await page.goto(BASE_URL + '/pricing', { waitUntil: 'domcontentloaded' });
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/cancel anytime/i);
    expect(text).toMatch(/no automatic renewal|nothing renews automatically/i);
    expect(text).not.toMatch(/300 members/i);
    expect(text).toMatch(/300 students/i);
    expect(text).not.toMatch(/\bmembers\b/i);
    expect(text).not.toMatch(/Seats per institution[^.\n]*1 account/i);
    expect(text).not.toMatch(/\b1 account\b/i);
    expect(text).not.toMatch(/\$0\s*forever/i);
    expect(text).toMatch(/free forever/i);
    // Comparison table price row separates price and period without "$0 forever".
    const priceRow = await page.locator('#compare table tbody tr').first().innerText();
    expect(priceRow).not.toMatch(/\$0\s*forever/i);
    // First FAQ (Free plan) derives counts/languages, India FAQ describes verification flow.
    const lastFaq = page.locator('.faq-item', { hasText: 'How are my solutions checked?' });
    await expect(lastFaq).toHaveCount(1);
    const lastFaqText = await lastFaq.innerText();
    expect(lastFaqText).not.toMatch(/contests are practice events|online checkout/i);
  });

  test('API plan features carry the same D3 wording and no 1-account seat claim', async ({ request }) => {
    const body = await (await request.get(BASE_URL + '/api/plans')).json();
    const all = JSON.stringify(body.plans);
    expect(all).not.toMatch(/300 members|1 account|cancel anytime/i);
    for (const plan of body.plans) {
      for (const feature of plan.features) {
        expect(feature).not.toMatch(/\bmembers\b/i);
        expect(feature).not.toMatch(/Seats per institution/i);
      }
    }
    const inst300 = body.plans.find((p) => p.id === 'institution_300');
    expect(inst300.name).toContain('300 students');
    expect(inst300.features).toContain('Institution seats included: 300 students');
  });

  test('homepage hero stats are unique and do not repeat the track count inside another stat', async ({ page }) => {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const stats = await page.locator('.hero-stats .hero-stat').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    expect(stats).toHaveLength(4);
    expect(new Set(stats).size).toBe(4);
    expect(stats.join('\n')).not.toMatch(/Lessons across \d+ learning tracks/i);
    expect(stats.join('\n')).not.toMatch(/120|6 learning tracks/i);
  });
});

test.describe('P2 D6: American spelling across site copy and data', () => {
  test('no British spellings remain in HTML text, content data, docs or app runtime copy', () => {
    test.setTimeout(60000);
    const bad = [];
    const htmlFiles = walk(ROOT, (f) => f.endsWith('.html'));
    for (const rel of htmlFiles) {
      const textSrc = visibleHtmlText(read(rel));
      for (const re of BRITISH) {
        const m = textSrc.match(re);
        if (m) { bad.push(`${rel}: "${m[0]}"`); break; }
      }
    }
    const dataFiles = [
      'data/lessons.json', 'data/tracks.json', 'data/plans.json', 'data/languages.json',
      'README.md', 'docs/ARCHITECTURE.md', 'docs/STUDENT_VERIFICATION.md'
    ];
    for (const rel of dataFiles) {
      const src = read(rel);
      for (const re of BRITISH) {
        const m = src.match(re);
        if (m) { bad.push(`${rel}: "${m[0]}"`); break; }
      }
    }
    for (const rel of ['app.js', 'playground-site/app.js', 'js/site.js', 'js/login.js', 'js/profile.js']) {
      const src = read(rel);
      for (const re of BRITISH) {
        const m = src.match(re);
        if (m) { bad.push(`${rel}: "${m[0]}"`); break; }
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(read('app.js')).toBe(read('playground-site/app.js'));
  });

  test('rendered key pages use American spelling', async ({ page }) => {
    for (const route of ['/', '/pricing', '/about', '/privacy', '/terms', '/login', '/leaderboard', '/contests']) {
      await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded' });
      const text = await page.locator('body').innerText();
      for (const re of BRITISH) {
        expect(text, `${route} matched ${re}`).not.toMatch(re);
      }
    }
  });
});

test.describe('P2 D7/D8/D9: brand, JTS GO vs Go, and language labels', () => {
  test('titles, meta, headings and footers use CODE SQUARED only', () => {
    const bad = [];
    for (const rel of walk(ROOT, (f) => f.endsWith('.html'))) {
      const html = read(rel);
      const parts = [];
      for (const m of html.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)) parts.push(['title', m[1]]);
      for (const m of html.matchAll(/<meta[^>]+(?:name="description"|property="og:description")[^>]+content="([^"]*)"/gi)) parts.push(['meta', m[1]]);
      for (const m of html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)) parts.push(['heading', m[1]]);
      for (const m of html.matchAll(/<footer[^>]*>([\s\S]*?)<\/footer>/gi)) parts.push(['footer', m[1]]);
      parts.push(['mailto', [...html.matchAll(/mailto:[^"']*/gi)].map((m) => m[0]).join(' ')]);
      for (const [kind, raw] of parts) {
        const text = visibleHtmlText(raw);
        if (/Code\s*Squared|Code\u00b2|Code2|Code%20Squared/.test(text)) bad.push(`${rel} ${kind}: ${text.slice(0, 80)}`);
        if (/Code\s*Squared|Code\u00b2|Code%202/.test(raw)) bad.push(`${rel} ${kind} raw brand variant`);
      }
      const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
      if (!/CODE SQUARED/.test(title)) bad.push(`${rel} title lacks CODE SQUARED: ${title}`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  test('metadata no longer claims only eight languages or conflates JTS GO with Go', () => {
    const bad = [];
    for (const rel of walk(ROOT, (f) => f.endsWith('.html'))) {
      const html = read(rel);
      for (const m of html.matchAll(/<meta[^>]+(?:name="description"|property="og:description")[^>]+content="([^"]*)"/gi)) {
        const v = m[1];
        if (/\beight languages\b|\b8 languages\b/i.test(v)) bad.push(`${rel}: ${v}`);
        if (/Python, C, C\+\+, Java, C#, Node\.js, React, and JTS GO/i.test(v)) bad.push(`${rel}: old 8-language list: ${v.slice(0, 120)}`);
      }
    }
    for (const rel of ['package.json', 'data/tracks.json', 'data/languages.json', 'playground-site/index.html', 'playground-site/editor.html']) {
      const src = read(rel);
      if (/120 lessons|\beight languages\b|\b8 languages\b/i.test(src)) bad.push(`${rel}: stale count/language text`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    const langs = readJson('data/languages.json');
    const jts = langs.find((l) => l.key === 'jts');
    const go = langs.find((l) => l.key === 'go');
    expect(jts.label).toBe('JTS GO');
    expect(go.label).toBe('Go');
    expect(jts.blurb).toMatch(/separate from Go/i);
    expect(go.blurb).not.toMatch(/JTS GO/i);
  });

  test('about page clarifies JTS GO is CODE SQUARED\'s own language, separate from Go', async ({ page }) => {
    await page.goto(BASE_URL + '/about', { waitUntil: 'domcontentloaded' });
    const text = await page.locator('body').innerText();
    expect(text).toMatch(/JTS GO/i);
    expect(text).toMatch(/separate from (?:the )?Go|own built-in teaching language/i);
    expect(text).toMatch(/19 languages, frameworks and runtimes/i);
    expect(text).not.toMatch(/JTS GO foundations/i);
  });

  test('main home and playground landing show all 19 editors with separate kind labels', async ({ page }) => {
    const langs = readJson('data/languages.json');
    expect(langs).toHaveLength(19);
    // Playground landing
    await page.goto(PLAYGROUND_URL + '/', { waitUntil: 'domcontentloaded' });
    const pgCards = page.locator('#languages .lang-card');
    await expect(pgCards).toHaveCount(19);
    const hrefs = await pgCards.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    for (const lang of langs) {
      expect(hrefs.some((h) => h && h.includes('lang=' + lang.key)), `playground card ${lang.key}`).toBe(true);
    }
    const cardInfo = await pgCards.evaluateAll((els) => els.map((e) => ({
      href: e.getAttribute('href'),
      name: (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim()
    })));
    expect(new Set(cardInfo.map((x) => x.name)).size).toBe(19);
    for (const lang of langs) {
      const card = cardInfo.find((x) => x.href && x.href.includes('lang=' + lang.key));
      expect(card, `playground card ${lang.key}`).toBeTruthy();
      expect(card.name).toContain(lang.label);
      expect(card.name).toMatch(/Open compiler/i);
    }
    const pgText = await page.locator('body').innerText();
    expect(pgText).toMatch(/19 languages, frameworks and runtimes/i);
    expect(pgText).not.toMatch(/\b8 languages\b|eight languages/i);
    const reactCard = page.locator('#languages .lang-card', { has: page.locator('h3', { hasText: /^React$/ }) });
    await expect(reactCard).toContainText(/Framework/i);
    const angularCard = page.locator('#languages .lang-card', { has: page.locator('h3', { hasText: /^AngularJS$/ }) });
    await expect(angularCard).toContainText(/Framework/i);
    const pypyCard = page.locator('#languages .lang-card', { has: page.locator('h3', { hasText: /^PyPy3$/ }) });
    await expect(pypyCard).toContainText(/Runtime/i);
    const goCard = page.locator('#languages .lang-card', { has: page.locator('h3', { hasText: /^Go$/ }) });
    await expect(goCard).toContainText(/Language/i);
    // Main home has both JTS GO and Go cards pointing at separate editor URLs.
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const homeHrefs = await page.locator('#languages .lang-card').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(homeHrefs.some((h) => /[?&]lang=jts(&|$)/.test(h || ''))).toBe(true);
    expect(homeHrefs.some((h) => /[?&]lang=go(&|$)/.test(h || ''))).toBe(true);
    // Every literal editor link from the data source still points at a supported language.
    for (const lang of langs) {
      const res = await page.request.get(toLocalUrl(lang.editor));
      expect(res.status(), lang.editor).toBe(200);
    }
  });
});

test.describe('P2 D11: start-track wording and unique accessible link names', () => {
  test('home and learn use Start track and unique names for repeated links', async ({ page }) => {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    const homeCards = (await page.locator('#tracks .track-card').allInnerTexts()).join('\n');
    expect(homeCards).not.toMatch(/Continue track/i);
    await expect(page.locator('#tracks .track-card .track-cta').first()).toContainText('Start track');
    const homeLangNames = await page.locator('#languages .lang-card').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim()));
    expect(new Set(homeLangNames).size).toBe(homeLangNames.length);
    const homeTrackNames = await page.locator('#tracks .track-card').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim()));
    expect(new Set(homeTrackNames).size).toBe(homeTrackNames.length);

    await login(page, 'free');
    await page.goto(BASE_URL + '/learn', { waitUntil: 'domcontentloaded' });
    const learnCards = (await page.locator('.track-card').allInnerTexts()).join('\n');
    expect(learnCards).not.toMatch(/Continue track/i);
    for (const selector of ['.track-card a.btn:not(.primary)', '.track-card a.btn.primary']) {
      const names = await page.locator(selector).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent.trim()));
      expect(names.length).toBe(10);
      expect(new Set(names).size, selector).toBe(10);
    }
  });
});

test.describe('P2 D12/D13/D14: owner legal details, contact hours and run-together text', () => {
  test('terms, privacy, about and contact show owner details and the published refund policy', async ({ page }) => {
    const owner = 'Sethupathi Technologies LLP';
    const email = 'Contact@jaytechsolutions.dpdns.org';
    const terms = await page.goto(BASE_URL + '/terms', { waitUntil: 'domcontentloaded' }).then(() => page.locator('body').innerText());
    expect(terms).toMatch(/last updated/i);
    expect(terms).toContain(owner);
    expect(terms).toContain(email);
    expect(terms).not.toMatch(/\[[^\]]+\]/);
    expect(terms).not.toMatch(/\[Legal contact email|\[date to be confirmed/i);
    expect(terms).toMatch(/acceptable use/i);
    expect(terms).toMatch(/billing/i);
    expect(terms).toMatch(/refunds?,\s*cancellation and renewal/i);
    expect(terms).toMatch(/7 days/i);
    expect(terms).toMatch(/14 days/i);
    expect(terms).toMatch(/10 business days/i);
    expect(terms).toMatch(/nothing renews automatically/i);
    expect(terms).toMatch(/liability/i);
    expect(terms).toMatch(/governing law/i);
    expect(terms).toMatch(/contact/i);
    const privacy = await page.goto(BASE_URL + '/privacy', { waitUntil: 'domcontentloaded' }).then(() => page.locator('body').innerText());
    expect(privacy).toMatch(/last updated/i);
    expect(privacy).toMatch(/contact email/i);
    expect(privacy).toContain(email);
    expect(privacy).not.toMatch(/\[[^\]]+\]/);
    const about = await page.goto(BASE_URL + '/about', { waitUntil: 'domcontentloaded' }).then(() => page.locator('body').innerText());
    expect(about).toMatch(/legal entity/i);
    expect(about).toMatch(/registered address|address/i);
    expect(about).toContain(owner);
    expect(about).toMatch(/RMK Towers/i);
    expect(about).toMatch(/Tenkasi 627811/i);
    expect(about).toContain(email);
    expect(about).not.toMatch(/\[[^\]]+\]/);
    const contact = await page.goto(BASE_URL + '/contact', { waitUntil: 'domcontentloaded' }).then(() => page.locator('body').innerText());
    expect(contact).toMatch(/business days/i);
    expect(contact).toMatch(/timezone|time zone/i);
    expect(contact).toMatch(/9:30.{0,3}18:30 IST/);
    expect(contact).toContain(email);
    expect(contact).toContain('+91 90033 68894');
  });

  test('run-together text is fixed on pricing, playground preview and footers', async ({ page }) => {
    const pricing = await page.goto(BASE_URL + '/pricing', { waitUntil: 'domcontentloaded' }).then(() => page.locator('body').innerText());
    expect(pricing).not.toMatch(/\$0\s*forever/i);
    const about = await page.goto(BASE_URL + '/about', { waitUntil: 'domcontentloaded' }).then(() => page.locator('body').innerText());
    expect(about).toMatch(/Practice\s*·\s*Learn/i);
    expect(about).not.toMatch(/Practice·Learn/);
    expect(about).not.toMatch(/Code²|Free on Cloudflare/i);

    await page.goto(PLAYGROUND_URL + '/', { waitUntil: 'domcontentloaded' });
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/Code²|Code Squared|Free on Cloudflare/);
    const labelTexts = await page.locator('.preview .pane-label').evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    expect(labelTexts.join(' | ')).toMatch(/main\.py\s*·\s*Python/);
    expect(labelTexts.join(' | ')).toMatch(/Terminal\s*·\s*output/);
    expect(labelTexts.join(' | ')).not.toMatch(/main\.pyPython|Terminaloutput/);
    // No unseparated footer links on main pages.
    const noSpace = [];
    for (const rel of walk(ROOT, (f) => f.endsWith('.html'))) {
      const html = read(rel);
      if (/<\/a>\u00b7|\u00b7<\/a>|<\/a>\|/.test(html)) noSpace.push(rel);
      if (/main\.pyPython|Terminaloutput/.test(html)) noSpace.push(rel + ' (preview concatenation)');
    }
    expect(noSpace, noSpace.join('\n')).toEqual([]);
  });
});
