/* Node test for the compiler postMessage contract (no browser needed). */
'use strict';
const assert = require('assert');
const proto = require('../js/compiler-protocol.js');

const MAIN = 'https://codesquared.pages.dev';
const PLAY = 'https://playgroundofcodesquared.pages.dev';

// Origin allow-list: exact matches only, opaque origins rejected.
assert.strictEqual(proto.isAllowedOrigin(MAIN, [MAIN, PLAY]), true);
assert.strictEqual(proto.isAllowedOrigin(PLAY, [MAIN, PLAY]), true);
assert.strictEqual(proto.isAllowedOrigin('https://evil.example', [MAIN, PLAY]), false);
assert.strictEqual(proto.isAllowedOrigin('https://codesquared.pages.dev.evil.example', [MAIN]), false);
assert.strictEqual(proto.isAllowedOrigin('null', [MAIN]), false);
assert.strictEqual(proto.isAllowedOrigin('', [MAIN]), false);
assert.strictEqual(proto.isAllowedOrigin(undefined, [MAIN]), false);

// Schema: only versioned, known message types pass.
const msg = proto.make('load-code', { lang: 'python', code: 'print(1)' });
const parsed = proto.parse(msg);
assert.strictEqual(parsed.type, 'load-code');
assert.strictEqual(parsed.payload.lang, 'python');
assert.strictEqual(proto.parse({ ns: 'other', v: 1, type: 'run' }), null);
assert.strictEqual(proto.parse({ ns: proto.NS, v: 2, type: 'run' }), null);
assert.strictEqual(proto.parse({ ns: proto.NS, v: 1, type: 'not-a-type' }), null);
assert.strictEqual(proto.parse('run'), null);
assert.strictEqual(proto.parse(null), null);
assert.strictEqual(proto.parse([proto.make('run')]), null);
const noPayload = proto.parse({ ns: proto.NS, v: 1, type: 'run', payload: [] });
assert.deepStrictEqual(noPayload.payload, {});

// Language registry: malformed values are rejected.
['python', 'c', 'cpp', 'java', 'csharp', 'node', 'react', 'jts', 'go', 'rust', 'typescript', 'php', 'kotlin', 'r', 'scala', 'sql', 'oracle', 'angular', 'pypy'].forEach((l) => {
  assert.strictEqual(proto.isLang(l), true, l);
});
['c&only=1pp', 'javascript', 'python3', '', null, 'CPP'].forEach((l) => {
  assert.strictEqual(proto.isLang(l), false, String(l));
});

console.log('protocol tests passed (origin validation + v1 schema + language registry)');
