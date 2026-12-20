// Playwright E2E configuration for CODE SQUARED.
// Target servers are configurable; by default the local Pages dev server and
// local playground server started by `npm run test:e2e:servers` are used.
const path = require('node:path');
const { defineConfig, devices } = require('@playwright/test');

const PORT_MAIN = Number(process.env.E2E_MAIN_PORT || 8788);
const PORT_PLAYGROUND = Number(process.env.E2E_PLAYGROUND_PORT || 8789);
const BASE_URL = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT_MAIN}`;
const PLAYGROUND_URL = process.env.E2E_PLAYGROUND_URL || `http://127.0.0.1:${PORT_PLAYGROUND}`;
const PERSIST_DIR = process.env.WRANGLER_PERSIST || path.join(__dirname, '.wrangler', 'e2e-state');
const SKIP_SERVERS = process.env.E2E_SKIP_SERVERS === '1';

const wrangler = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const baseEnv = { ...process.env, WRANGLER_HIDE_BANNER: 'true' };

const webServer = SKIP_SERVERS ? undefined : [
  {
    command: `${wrangler} --yes wrangler@latest pages dev . --port ${PORT_MAIN} --ip 127.0.0.1 --persist-to "${PERSIST_DIR}"`,
    url: `${BASE_URL}/api/auth/config`,
    reuseExistingServer: true,
    timeout: 120000,
    env: baseEnv
  },
  {
    command: `${wrangler} --yes wrangler@latest pages dev playground-site --port ${PORT_PLAYGROUND} --ip 127.0.0.1 --persist-to "${PERSIST_DIR}-playground"`,
    url: `${PLAYGROUND_URL}/`,
    reuseExistingServer: true,
    timeout: 120000,
    env: baseEnv
  }
];

module.exports = defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.js',
  globalSetup: require.resolve('./tests/e2e/support/global-setup.js'),
  timeout: 60000,
  expect: { timeout: 8000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'tests/e2e/report', open: 'never' }],
    ['json', { outputFile: 'tests/e2e/results.json' }]
  ],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 15000,
    navigationTimeout: 30000
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } }
    },
    {
      name: 'mobile',
      testMatch: /(a11y|visual|responsive)\.spec\.js/,
      use: { ...devices['Pixel 5'], viewport: { width: 375, height: 812 } }
    }
  ],
  webServer,
  metadata: { BASE_URL, PLAYGROUND_URL }
});

module.exports.BASE_URL = BASE_URL;
module.exports.PLAYGROUND_URL = PLAYGROUND_URL;
module.exports.PERSIST_DIR = PERSIST_DIR;
