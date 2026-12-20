// P0 A3 (and early coverage for E3/E4/E5/E8): /editor?lang= routing, fallback notice, runtime labels.
const { test, expect } = require('@playwright/test');
const { BASE_URL, PLAYGROUND_URL, SUPPORTED_LANGS } = require('./support/helpers');

const LANGS = {
  jts: { label: 'JTS GO', file: 'main.jts', runtime: 'JTS GO', badge: 'JTS GO (built-in)' },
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

async function readEditorState(page) {
  return page.evaluate(() => {
    const notice = document.getElementById('langNotice');
    const active = document.querySelector('.lang-tab.active');
    const inactive = document.querySelector('.lang-tab:not(.active)');
    const activeStyle = active ? getComputedStyle(active) : null;
    const inactiveStyle = inactive ? getComputedStyle(inactive) : null;
    const pkgSelect = document.getElementById('packageSelect');
    const pkgInput = document.getElementById('pythonPkgInput');
    return {
      title: document.title,
      fileName: document.getElementById('fileName')?.textContent,
      active: [...document.querySelectorAll('.lang-tab.active')].map((b) => b.getAttribute('data-lang')),
      selected: [...document.querySelectorAll('.lang-tab[aria-selected="true"]')].map((b) => b.getAttribute('data-lang')),
      runtime: document.getElementById('runtimeBadge')?.textContent,
      noticeHidden: notice ? notice.hidden : null,
      noticeText: notice ? notice.textContent : '',
      noticeImages: notice ? notice.querySelectorAll('img,script').length : 0,
      codeLength: document.getElementById('editor')?.value.length || 0,
      pkgHidden: pkgSelect ? pkgSelect.hidden : null,
      pkgInputHidden: pkgInput ? pkgInput.hidden : null,
      pkgVisible: !!(pkgSelect && !pkgSelect.hidden && pkgSelect.offsetParent !== null),
      activeStyle: activeStyle ? `${activeStyle.backgroundColor}|${activeStyle.color}|${activeStyle.borderColor}` : null,
      inactiveStyle: inactiveStyle ? `${inactiveStyle.backgroundColor}|${inactiveStyle.color}|${inactiveStyle.borderColor}` : null
    };
  });
}

test.describe('P0 A3: /editor?lang= selects language, file, toolbar and runtime', () => {
  test('every supported ?lang= selects the matching tab, file extension, runtime and package controls', async ({ page }) => {
    test.setTimeout(150000);
    for (const key of SUPPORTED_LANGS) {
      const info = LANGS[key];
      await page.goto(`${PLAYGROUND_URL}/editor?lang=${key}&only=1`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.lang-tab.active');
      await page.waitForFunction((expected) => document.getElementById('fileName')?.textContent === expected, info.file);
      const state = await readEditorState(page);
      expect(state.title, key).toBe('CODE SQUARED — ' + info.label);
      expect(state.fileName, key).toBe(info.file);
      expect(state.active, key).toEqual([key]);
      expect(state.selected, key).toEqual([key]);
      expect(state.runtime, key).toContain(info.runtime === 'JavaScript' ? 'JavaScript' : info.runtime);
      expect(state.noticeHidden, key).toBe(true);
      expect(state.codeLength, key).toBeGreaterThan(10);
      expect(state.activeStyle, key).not.toBe(state.inactiveStyle);
      if (key === 'python') {
        expect(state.pkgHidden, 'python package select visible').toBe(false);
        expect(state.pkgInputHidden, 'python package input visible').toBe(false);
        expect(state.pkgVisible, 'python package select rendered').toBe(true);
      } else {
        expect(state.pkgHidden, `${key} package select hidden`).toBe(true);
        expect(state.pkgInputHidden, `${key} package input hidden`).toBe(true);
        expect(state.pkgVisible, `${key} package select not rendered`).toBe(false);
      }
    }
  });

  test('invalid and missing lang fall back to JTS GO with a visible, safe notice', async ({ page }) => {
    for (const url of [`${PLAYGROUND_URL}/editor`, `${PLAYGROUND_URL}/editor?lang=bogus`]) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.lang-tab.active');
      const state = await readEditorState(page);
      expect(state.active).toEqual(['jts']);
      expect(state.fileName).toBe('main.jts');
      expect(state.title).toBe('CODE SQUARED — JTS GO');
      expect(state.noticeHidden).toBe(false);
      expect(state.noticeText).toMatch(/JTS GO/);
      if (url.includes('bogus')) expect(state.noticeText).toMatch(/not supported/i);
      else expect(state.noticeText).toMatch(/default/i);
      expect(state.codeLength).toBeGreaterThan(10);
    }
  });

  test('notice is text-safe and disappears after choosing a language', async ({ page }) => {
    const payload = '<img src=x onerror="window.__xss=1">';
    await page.goto(`${PLAYGROUND_URL}/editor?lang=${encodeURIComponent(payload)}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#langNotice:not([hidden])');
    const notice = page.locator('#langNotice');
    await expect(notice).toContainText(payload);
    expect(await notice.locator('img,script').count()).toBe(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    await page.locator('.lang-tab[data-lang="python"]').click();
    await page.waitForFunction(() => document.getElementById('fileName')?.textContent === 'main.py');
    await expect(notice).toBeHidden();
    const state = await readEditorState(page);
    expect(state.title).toBe('CODE SQUARED — Python');
    expect(state.active).toEqual(['python']);
    expect(state.selected).toEqual(['python']);
    expect(state.pkgHidden).toBe(false);
    expect(state.pkgInputHidden).toBe(false);
  });

  test('embedded root /playground route preserves language and fallback notice', async ({ page }) => {
    await page.goto(`${BASE_URL}/playground?lang=cpp&only=1&embed=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lang-tab.active');
    let state = await readEditorState(page);
    expect(state.active).toEqual(['cpp']);
    expect(state.fileName).toBe('main.cpp');
    expect(state.title).toBe('CODE SQUARED — C++');
    expect(state.noticeHidden).toBe(true);
    await page.goto(`${BASE_URL}/playground?lang=not-a-language&embed=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#langNotice:not([hidden])');
    state = await readEditorState(page);
    expect(state.active).toEqual(['jts']);
    expect(state.fileName).toBe('main.jts');
    expect(state.noticeText).toMatch(/not supported/i);
  });

  test('no-JS notice is hidden when JavaScript runs', async ({ page }) => {
    await page.goto(`${PLAYGROUND_URL}/editor?lang=python`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#editor');
    const visibleNoscript = await page.locator('noscript').evaluateAll((els) => els.filter((el) => {
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
    }).length);
    expect(visibleNoscript).toBe(0);
    // Any dedicated no-JS banner element is hidden by JS.
    const banners = await page.locator('[data-nojs],[data-no-js],.no-js-banner,.noscript-banner').evaluateAll((els) => els.filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').length);
    expect(banners).toBe(0);
  });
});
