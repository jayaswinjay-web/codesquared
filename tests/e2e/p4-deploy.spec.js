// P5 deployment hygiene: Cloudflare Pages `wrangler pages deploy` does not
// honor `.assetsignore`; it only ignores a small hard-coded list. Deploying
// the repository root therefore publishes tests, docs, migrations and local
// files. These tests verify that `tools/build_deploy.py` stages clean public
// directories for both Pages projects.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test, expect } = require('@playwright/test');

const ROOT = path.resolve(__dirname, '..', '..');
const PLAYGROUND_URL = process.env.E2E_PLAYGROUND_URL || 'http://127.0.0.1:8789';
const SCRIPT = path.join(ROOT, 'tools', 'build_deploy.py');
const OUT_ROOT = path.join(ROOT, 'test-results');

function buildStaging(target) {
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const out = fs.mkdtempSync(path.join(OUT_ROOT, `deploy-${target}-`));
  const result = spawnSync(process.env.PYTHON || 'python', ['-X', 'utf8', SCRIPT, '--target', target, '--out', out], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  return out;
}

function listFiles(dir) {
  const files = [];
  const walk = (current, prefix = '') => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path.join(current, entry.name), rel);
      else if (entry.isFile()) files.push(rel);
    }
  };
  walk(dir);
  return files.sort();
}

test.describe('P5 deployment staging hygiene', () => {
  test('main-site staging contains only public runtime assets', () => {
    const out = buildStaging('main');
    try {
      const files = listFiles(out);
      const top = new Set(fs.readdirSync(out));

      for (const forbidden of [
        '.git', '.wrangler', '.assetsignore', '.gitignore', 'node_modules', 'test-results',
        'tests', 'tools', 'docs', 'migrations', 'playground-site', 'functions',
        'README.md', 'CHANGELOG.md', 'CONTRIBUTORS.md', 'package.json', 'package-lock.json',
        'playwright.config.js', 'serve.py', 'wrangler.toml', 'firebase-debug.log', 'probe-worker.js'
      ]) {
        expect(top.has(forbidden), `staging must not contain ${forbidden}`).toBe(false);
      }

      for (const rel of files) {
        expect(rel, rel).not.toMatch(/(^|\/)(tests|docs|tools|migrations|playground-site|node_modules|\.git|\.wrangler)(\/|$)/);
        expect(rel, rel).not.toMatch(/(^|\/)firebase-debug\.log$/);
        if (!rel.startsWith('vendor/')) {
          expect(rel, rel).not.toMatch(/\.(md|py|log|toml)$/);
        }
      }

      for (const required of [
        '_headers', 'index.html', 'contact.html', 'pricing.html', 'learn.html', 'practice.html',
        'problem.html', 'playground.html', 'admin.html', 'app.js', 'toolchain-sw.js',
        'robots.txt', 'sitemap.xml', 'manifest.webmanifest', 'og-image.png', 'favicon.svg',
        'css/site.css', 'js/site.js', 'js/admin.js', 'data/plans.json', 'data/languages.json',
        'data/lessons.json', 'data/tracks.json', 'data/problems.json',
        'learn/algorithms.html', 'learn/algorithms/lesson-1.html', 'practice/p001.html',
        'vendor/wasm-oj/dist/index.js', 'vendor/kotlin/kotlin-compiler-worker.js'
      ]) {
        expect(files, `missing ${required}`).toContain(required);
      }

      // _headers is required at the deployment root for CSP/COOP/COEP.
      expect(fs.readFileSync(path.join(out, '_headers'), 'utf8'))
        .toBe(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'));
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  });

  test('standalone compiler staging is static-only and excludes main-site APIs', () => {
    const out = buildStaging('playground');
    try {
      const files = listFiles(out);
      const top = new Set(fs.readdirSync(out));

      for (const forbidden of [
        '.git', '.wrangler', '.assetsignore', '.gitignore', 'node_modules', 'test-results',
        'tests', 'tools', 'docs', 'migrations', 'functions', 'README.md', 'CHANGELOG.md',
        'package.json', 'package-lock.json', 'playwright.config.js', 'serve.py', 'wrangler.toml',
        'firebase-debug.log'
      ]) {
        expect(top.has(forbidden), `staging must not contain ${forbidden}`).toBe(false);
      }

      for (const rel of files) {
        const inVendor = rel.startsWith('vendor/');
        if (!inVendor) expect(rel, rel).not.toMatch(/\.(md|py|log|toml)$/);
        expect(rel, rel).not.toMatch(/(^|\/)(tests|docs|tools|migrations|node_modules|\.git|\.wrangler)(\/|$)/);
      }

      for (const required of [
        '_headers', 'index.html', 'editor.html', '404.html', 'app.js',
        'compiler-child.js', 'compiler-protocol.js', 'robots.txt', 'sitemap.xml',
        'manifest.webmanifest', 'og-image.png', 'favicon.svg', 'styles.css',
        'js/angular-runner.js', 'vendor/wasm-oj/dist/index.js',
        'vendor/kotlin/kotlin-compiler-worker.js', 'vendor/scala/worker.js'
      ]) {
        expect(files, `missing ${required}`).toContain(required);
      }

      // The compiled app must stay byte-identical to the main-site embed app.
      expect(fs.readFileSync(path.join(out, 'app.js')))
        .toEqual(fs.readFileSync(path.join(ROOT, 'app.js')));
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  });

  test('repository-only paths return 404 even when present in the local repo root', async ({ request, playwright }) => {
    const blocked = [
      '/README.md', '/CHANGELOG.md', '/CONTRIBUTORS.md', '/package.json',
      '/package-lock.json', '/wrangler.toml', '/playwright.config.js', '/serve.py',
      '/tests/e2e/support/seed-local.js', '/docs/DEPLOYMENT.md',
      '/migrations/0006_contact_requests.sql', '/tools/build_home.py',
      '/firebase-debug.log', '/.assetsignore', '/.gitignore',
      '/playground-site/', '/playground-site/app.js'
    ];
    for (const p of blocked) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect(res.status(), `main ${p}`).toBe(404);
      expect(res.headers()['cache-control'], `main ${p}`).toContain('no-store');
    }
    for (const p of ['/', '/contact', '/pricing', '/api/plans']) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect(res.status(), `main allowed ${p}`).toBe(200);
    }

    // The standalone compiler deploy is static-only and has no repository files.
    const pg = await playwright.request.newContext({ baseURL: PLAYGROUND_URL });
    try {
      for (const p of ['/README.md', '/tests/e2e/support/seed-local.js', '/playground-site/app.js', '/docs/DEPLOYMENT.md']) {
        expect((await pg.get(p, { maxRedirects: 0 })).status(), `playground ${p}`).toBe(404);
      }
    } finally {
      await pg.dispose();
    }
  });
});
