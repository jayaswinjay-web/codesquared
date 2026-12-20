// Global setup: ensure the local D1 database is seeded with deterministic E2E
// accounts before tests run. Set E2E_SKIP_SEED=1 to reuse existing data.
const path = require('node:path');
const { spawnSync } = require('node:child_process');

module.exports = async function globalSetup() {
  if (process.env.E2E_SKIP_SEED === '1') return;
  const script = path.join(__dirname, 'seed-local.js');
  const result = spawnSync(process.execPath, [script], {
    stdio: 'inherit',
    env: {
      ...process.env,
      WRANGLER_PERSIST: process.env.WRANGLER_PERSIST || path.join(__dirname, '..', '..', '..', '.wrangler', 'e2e-state')
    }
  });
  if (result.status !== 0) throw new Error('E2E seed script failed with exit code ' + result.status);
};
