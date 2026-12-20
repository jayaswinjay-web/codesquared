// P0 A1 + A6: language links across both sites and anchor integrity.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const {
  ROOT, BASE_URL, PLAYGROUND_URL, PROD_MAIN, PROD_PLAYGROUND,
  SUPPORTED_LANGS, login, toLocalUrl
} = require('./support/helpers');

const FILE_EXT = /\.(html|js|json)$/i;
const SKIP_DIRS = new Set(['node_modules', '.git', '.wrangler', 'vendor', 'docs', 'tests', 'tools', 'report', 'test-results']);

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (FILE_EXT.test(entry.name)) out.push(full);
  }
  return out;
}

const LANG_INFO = {
  jts: { label: 'JTS GO', file: 'main.jts', runtime: 'JTS GO (built-in)', badge: 'JTS GO (built-in)' },
  python: { label: 'Python', file: 'main.py', runtime: 'Pyodide', badge: 'Pyodide loads on first run' },
  c: { label: 'C', file: 'main.c', runtime: 'Clang 22', badge: 'Clang 22 loads on first run' },
  cpp: { label: 'C++', file: 'main.cpp', runtime: 'Clang 22', badge: 'Clang 22 loads on first run' },
  java: { label: 'Java', file: 'Main.java', runtime: 'javac + TeaVM', badge: 'javac + TeaVM loads on first run' },
  csharp: { label: 'C#', file: 'Program.cs', runtime: 'C# (built-in)', badge: 'C# (built-in)' },
  node: { label: 'Node.js', file: 'main.js', runtime: 'JavaScript', badge: 'JavaScript (built-in)' },
  react: { label: 'React', file: 'App.jsx', runtime: 'React + Babel', badge: 'React + Babel loads on first run' },
  go: { label: 'Go', file: 'main.go', runtime: 'Go in the browser', badge: 'Go in the browser loads on first run' },
  rust: { label: 'Rust', file: 'main.rs', runtime: 'Rust in the browser', badge: 'Rust in the browser loads on first run' },
  typescript: { label: 'TypeScript', file: 'main.ts', runtime: 'TypeScript in the browser', badge: 'TypeScript in the browser loads on first run' },
  php: { label: 'PHP', file: 'index.php', runtime: 'PHP 8.4 in the browser', badge: 'PHP 8.4 in the browser loads on first run' },
  kotlin: { label: 'Kotlin', file: 'Main.kt', runtime: 'Kotlin K2 (Wasm)', badge: 'Kotlin K2 (Wasm) loads on first run' },
  r: { label: 'R', file: 'main.R', runtime: 'R in the browser', badge: 'R in the browser loads on first run' },
  scala: { label: 'Scala', file: 'Main.scala', runtime: 'Scala 3 (Wasm)', badge: 'Scala 3 (Wasm) loads on first run' },
  sql: { label: 'SQL', file: 'main.sql', runtime: 'SQLite (sql.js)', badge: 'SQLite (sql.js) loads on first run' },
  oracle: { label: 'Oracle DB', file: 'main.sql', runtime: 'SQLite + Oracle dialect (translation)', badge: 'SQLite + Oracle dialect (translation) loads on first run' },
  angular: { label: 'AngularJS', file: 'app.js', runtime: 'AngularJS 1.8.3', badge: 'AngularJS 1.8.3 loads on first run' },
  pypy: { label: 'PyPy3', file: 'main.py', runtime: 'Python-compatible', badge: 'Python-compatible loads on first run' }
};

function localTargetFromHref(href) {
  // Map production URLs to local servers, matching helpers.toLocalUrl.
  return toLocalUrl(href, BASE_URL);
}

test.describe('P0 A1: all ?lang= links use supported languages', () => {
  test('static audit: every literal ?lang= value is supported and no malformed C++ editor link exists', () => {
    const files = walkFiles(ROOT);
    const seen = new Map();
    const bad = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      const text = fs.readFileSync(file, 'utf8');
      if (/only=1pp/.test(text) || /[?&]lang=c&(?:amp;)?only=1pp/.test(text)) {
        bad.push(`${rel}: malformed C++/only=1 link`);
      }
      const re = /[?&]lang=([A-Za-z0-9_-]+)/g;
      let m;
      while ((m = re.exec(text))) {
        const value = m[1];
        seen.set(value, (seen.get(value) || 0) + 1);
        if (!SUPPORTED_LANGS.includes(value)) bad.push(`${rel}: unsupported lang=${value}`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(seen.size).toBeGreaterThanOrEqual(SUPPORTED_LANGS.length);
    for (const key of SUPPORTED_LANGS) expect(seen.has(key), `expected a literal link for ${key}`).toBe(true);
  });

  test('static audit: anchors whose text names a language point at that language', () => {
    const labelToKey = Object.entries(LANG_INFO)
      .map(([key, info]) => ({ key, label: info.label }))
      .filter((x) => x.label.length > 1)
      .sort((a, b) => b.label.length - a.label.length);
    const bad = [];
    const files = walkFiles(ROOT).filter((f) => f.endsWith('.html'));
    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      const html = fs.readFileSync(file, 'utf8');
      const anchorRe = /<a\b[^>]*href="([^"]*[?&]lang=[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
      let m;
      while ((m = anchorRe.exec(html))) {
        const href = m[1].replace(/&amp;/g, '&');
        const text = m[2].replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
        const lang = new URLSearchParams(href.split('?')[1] || '').get('lang');
        for (const { key, label } of labelToKey) {
          const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(`(^|[^A-Za-z0-9+#])${escaped}($|[^A-Za-z0-9+#])`, 'i');
          if (re.test(text) && lang !== key) {
            // Don't flag an anchor that lists several languages (e.g. a footer/meta link).
            const matches = labelToKey.filter((x) => new RegExp(`(^|[^A-Za-z0-9+#])${x.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^A-Za-z0-9+#])`, 'i').test(text));
            if (matches.length === 1) bad.push(`${rel}: anchor "${text.slice(0, 60)}" -> lang=${lang}, expected ${key}`);
            break;
          }
        }
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  test('static audit: all account/admin/profile hash links resolve to IDs on the target pages', () => {
    const pageIds = {};
    for (const rel of ['profile.html', 'admin.html', 'index.html', 'pricing.html', 'playground-site/editor.html', 'playground.html']) {
      const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      pageIds['/' + rel.replace(/\.html$/, '')] = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    }
    pageIds['/profile'] = pageIds['/profile'];
    pageIds['/admin'] = pageIds['/admin'];
    pageIds['/'] = pageIds['/index'];
    pageIds['/pricing'] = pageIds['/pricing'];
    const expected = [
      ['account.html', '/profile#data', 'data'],
      ['institution.html', '/admin#institutions', 'institutions'],
      ['institution.html', '/admin#invites', 'invites'],
      ['account.html', '/admin#institutions', 'institutions'],
      ['pricing.html', '/admin#plan-requests', 'plan-requests']
    ];
    for (const [file, href, id] of expected) {
      const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
      if (!html.includes(href)) continue;
      const target = href.split('#')[0];
      const ids = pageIds[target];
      expect(ids, `missing built-in id map for ${target}`).toBeTruthy();
      expect(ids.has(id), `${file} links to ${href} but ${target} has no id="${id}"`).toBe(true);
    }
  });

  test('/learn C++ links use /learn/cpp or lang=cpp and never lang=c', async ({ page }) => {
    await login(page, 'free');
    await page.goto(BASE_URL + '/learn', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.track-card');
    const cppCard = page.locator('.track-card[data-track="cpp"]');
    await expect(cppCard).toHaveCount(1);
    await expect(cppCard).toContainText('C++');
    await expect(cppCard.locator('a[href="/learn/cpp"]')).toHaveCount(1);
    const linkData = await page.locator('a[href*="lang="]').evaluateAll((as) => as.map((a) => ({ href: a.href, text: (a.textContent || '').trim(), card: (a.closest('.track-card')?.textContent || '') })));
    for (const l of linkData) {
      const u = new URL(l.href);
      const lang = u.searchParams.get('lang');
      expect(SUPPORTED_LANGS, `unsupported lang on ${l.href}`).toContain(lang);
      if (/c\+\+/i.test(l.text) || /c\+\+/i.test(l.card)) {
        expect(lang, `C++ link ${l.text} -> ${l.href}`).not.toBe('c');
      }
    }
  });

  test('browser audit: every literal editor/embed language URL opens the matching language', async ({ page }) => {
    test.setTimeout(120000);
    const targets = new Map();
    for (const key of SUPPORTED_LANGS) {
      targets.set(`${PLAYGROUND_URL}/editor?lang=${key}&only=1`, key);
    }
    // Also cover relative embed URLs found in the main site's HTML/JS.
    const embedLangs = new Set();
    for (const file of walkFiles(ROOT).filter((f) => f.endsWith('.html') || f.endsWith('.js'))) {
      const text = fs.readFileSync(file, 'utf8');
      const re = /\/playground\?lang=([a-z0-9_-]+)[^"'<> ]*?embed=1/gi;
      let m;
      while ((m = re.exec(text))) embedLangs.add(m[1]);
    }
    for (const key of embedLangs) {
      if (!SUPPORTED_LANGS.includes(key)) continue;
      targets.set(`${BASE_URL}/playground?lang=${key}&only=1&embed=1`, key);
    }
    for (const [url, key] of targets) {
      const res = await page.goto(url, { waitUntil: 'domcontentloaded' });
      expect(res && res.status(), `status for ${url}`).toBeLessThan(400);
      await page.waitForSelector('.lang-tab.active');
      const state = await page.evaluate(() => ({
        active: [...document.querySelectorAll('.lang-tab.active')].map((b) => b.getAttribute('data-lang')),
        selected: [...document.querySelectorAll('.lang-tab[aria-selected="true"]')].map((b) => b.getAttribute('data-lang')),
        file: document.getElementById('fileName')?.textContent
      }));
      expect(state.active, url).toEqual([key]);
      expect(state.selected, url).toEqual([key]);
      expect(state.file, url).toBe(LANG_INFO[key].file);
    }
  });
});

test.describe('P0 A6: required anchors exist', () => {
  test('index, pricing, playground editor and cross-page anchors exist', async ({ page }) => {
    const checks = [
      ['/', ['main', 'languages', 'tracks', 'practice', 'compete', 'accounts']],
      ['/pricing', ['main', 'institutions', 'compare', 'requestSection']],
      ['/leaderboard', ['main']]
    ];
    for (const [route, ids] of checks) {
      await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded' });
      for (const id of ids) {
        expect(await page.locator('#' + id).count(), `${route} #${id}`).toBeGreaterThan(0);
      }
    }
    await page.goto(PLAYGROUND_URL + '/editor', { waitUntil: 'domcontentloaded' });
    for (const id of ['main', 'editor']) {
      expect(await page.locator('#' + id).count(), `/editor #${id}`).toBeGreaterThan(0);
    }
    await page.goto(PLAYGROUND_URL + '/', { waitUntil: 'domcontentloaded' });
    for (const id of ['main', 'languages']) {
      expect(await page.locator('#' + id).count(), `/ #${id}`).toBeGreaterThan(0);
    }
    // Cross-page account/admin anchors are real IDs even though those pages are signed-in.
    await login(page, 'superadmin');
    await page.goto(BASE_URL + '/profile#data', { waitUntil: 'domcontentloaded' });
    expect(await page.locator('#data').count()).toBe(1);
    await page.goto(BASE_URL + '/admin#institutions', { waitUntil: 'domcontentloaded' });
    expect(await page.locator('#institutions').count()).toBe(1);
    await page.goto(BASE_URL + '/admin#invites', { waitUntil: 'domcontentloaded' });
    expect(await page.locator('#invites').count()).toBe(1);
  });
});
