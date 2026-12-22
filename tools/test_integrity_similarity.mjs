import assert from 'node:assert/strict';
import { normalizeSource, sourceSimilarity, findSimilarPairs } from '../functions/api/_integrity.js';

const a = `def solve(arr):\n    # sum values\n    total = 0\n    for x in arr:\n        total += x\n    return total\n`;
const b = `def solve(arr):\n\n    total = 0  // same logic\n    for x in arr:\n        total += x\n    return total\n`;
const c = `def solve(arr):\n    seen = {}\n    for i, x in enumerate(arr):\n        if -x in seen:\n            return (seen[-x], i)\n        seen[x] = i\n    return (-1, -1)\n`;

assert.ok(normalizeSource(a).includes('total = 0'));
assert.equal(sourceSimilarity(a, b) >= 0.9, true, 'near-identical code detected');
assert.equal(sourceSimilarity(a, c) < 0.4, true, 'different code not flagged');
assert.equal(sourceSimilarity('print(1)', 'print(1)'), 0, 'tiny snippets are skipped');

const pairs = findSimilarPairs([
  { userId: 'u1', username: 'alice', problemId: 'p001', code: a },
  { userId: 'u2', username: 'bob', problemId: 'p001', code: b },
  { userId: 'u3', username: 'carol', problemId: 'p001', code: c },
  { userId: 'u1', username: 'alice', problemId: 'p002', code: a },
  { userId: 'u1', username: 'alice', problemId: 'p002', code: b }
]);
assert.equal(pairs.length, 1);
assert.equal(pairs[0].problemId, 'p001');
assert.equal(pairs[0].a.username, 'alice');
assert.equal(pairs[0].b.username, 'bob');
assert.ok(pairs[0].similarity >= 0.82);
console.log('integrity similarity tests passed');
