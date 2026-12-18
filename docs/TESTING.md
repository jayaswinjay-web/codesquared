# Testing

Run the automated checks from the repository root with Node.js (no install step or third-party test dependency is required):

```bash
npm test
```

This runs:

- `npm run test:protocol` — compiler iframe message origin, schema, and language-registry checks.
- `npm run test:content` — JSON parsing and structural integrity checks for `data/problems.json` and `data/lessons.json`, including required fields, unique IDs, test-case shapes, and starter code for every supported problem language.

Run either check independently when working on its area.

## Additional release checks

Automated dataset and protocol checks do not replace browser or deployment verification. Before a production release:

- Run full Playwright smoke tests for all pages and main flows.
- Verify problem links, filters, and playground handoff.
- Verify mobile layouts.
- Verify Cloudflare Pages deployment and configured D1 bindings/migrations.
- Verify no secrets are committed.

## Scope

The repository is static-first. The current Node checks validate the compiler message contract and learning-content structure; they do not execute learner submissions, test the browser runtimes, or verify remote Cloudflare services.
