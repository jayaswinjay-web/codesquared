// Regression tests for the server-side Paiza fallback used by /api/judge when
// the configured Judge0-compatible endpoint(s) are unavailable.
import assert from 'node:assert/strict';
import { executeAtPaiza, PAIZA_LANGS } from '../functions/api/_judge-paiza.js';

const originalFetch = globalThis.fetch;

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

function installFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    return handler(String(url), options, calls.length);
  };
  return calls;
}

try {
  assert.deepEqual(Object.keys(PAIZA_LANGS).sort(), ['c', 'cpp', 'csharp', 'java', 'javascript', 'python']);

  // Successful Python run.
  let calls = installFetch(async (url) => {
    if (url.endsWith('/runners/create')) return response(200, { id: 'run-1', status: 'running' });
    if (url.includes('/runners/get_status')) return response(200, { id: 'run-1', status: 'completed' });
    if (url.includes('/runners/get_details')) {
      return response(200, {
        id: 'run-1', status: 'completed', result: 'success', exit_code: '0',
        stdout: '7\n', stderr: '', time: '0.03'
      });
    }
    throw new Error('unexpected url ' + url);
  });
  let result = await executeAtPaiza({}, 'python', 'a,b=map(int,input().split())\nprint(a+b)', '3 4');
  assert.equal(result.serviceError, undefined);
  assert.equal(result.statusId, 3);
  assert.equal(result.stdout, '7\n');
  assert.equal(result.timeMs, 30);
  const createCall = calls.find((c) => c.url.endsWith('/runners/create'));
  assert.ok(createCall, 'create request made');
  const body = new URLSearchParams(createCall.options.body);
  assert.equal(body.get('language'), 'python3');
  assert.equal(body.get('source_code'), 'a,b=map(int,input().split())\nprint(a+b)');
  assert.equal(body.get('input'), '3 4');
  assert.equal(body.get('api_key'), 'guest');

  // JavaScript maps to Paiza's javascript runner and preserves Node stdin behavior output.
  calls = installFetch(async (url) => {
    if (url.endsWith('/runners/create')) return response(200, { id: 'run-js' });
    if (url.includes('/runners/get_status')) return response(200, { status: 'completed' });
    return response(200, { status: 'completed', result: 'success', exit_code: '0', stdout: 'hi\n', stderr: '', time: '0.01' });
  });
  result = await executeAtPaiza({}, 'javascript', 'console.log("hi")', '');
  assert.equal(result.statusId, 3);
  const jsBody = new URLSearchParams(calls.find((c) => c.url.endsWith('/runners/create')).options.body);
  assert.equal(jsBody.get('language'), 'javascript');

  // Compile error.
  installFetch(async (url) => {
    if (url.endsWith('/runners/create')) return response(200, { id: 'run-c' });
    if (url.includes('/runners/get_status')) return response(200, { status: 'completed' });
    return response(200, {
      status: 'completed', build_result: 'failure', build_stderr: 'Main.c: syntax error', result: null
    });
  });
  result = await executeAtPaiza({}, 'c', 'broken', '');
  assert.equal(result.statusId, 6);
  assert.match(result.compileOutput, /syntax error/);

  // Runtime error.
  installFetch(async (url) => {
    if (url.endsWith('/runners/create')) return response(200, { id: 'run-py' });
    if (url.includes('/runners/get_status')) return response(200, { status: 'completed' });
    return response(200, {
      status: 'completed', result: 'failure', exit_code: '1', stdout: '', stderr: 'ValueError: boom', time: '0.01'
    });
  });
  result = await executeAtPaiza({}, 'python', 'raise ValueError("boom")', '');
  assert.equal(result.statusId, 11);
  assert.match(result.stderr, /ValueError/);

  // Time limit.
  installFetch(async (url) => {
    if (url.endsWith('/runners/create')) return response(200, { id: 'run-tle' });
    if (url.includes('/runners/get_status')) return response(200, { status: 'completed' });
    return response(200, {
      status: 'completed', result: 'failure', exit_code: '137', stdout: '', stderr: 'Killed', time: '5.0'
    });
  });
  result = await executeAtPaiza({}, 'python', 'while True: pass', '');
  assert.equal(result.statusId, 5);

  // Upstream failure returns a service error.
  installFetch(async () => response(503, { error: 'down' }));
  result = await executeAtPaiza({}, 'python', 'print(1)', '');
  assert.equal(result.serviceError, true);

  // Unsupported language and opt-out never call the network.
  let networkCalled = false;
  globalThis.fetch = async () => { networkCalled = true; throw new Error('should not fetch'); };
  assert.equal((await executeAtPaiza({}, 'ruby', 'puts 1', '')).serviceError, true);
  assert.equal((await executeAtPaiza({ JUDGE_DISABLE_PAIZA: '1' }, 'python', 'print(1)', '')).serviceError, true);
  assert.equal(networkCalled, false);

  // Custom runner URL and API key are honored.
  calls = installFetch(async (url) => {
    assert.ok(url.startsWith('https://runner.internal/'), 'custom base used: ' + url);
    if (url.endsWith('/runners/create')) return response(200, { id: 'run-x' });
    if (url.includes('/runners/get_status')) return response(200, { status: 'completed' });
    return response(200, { status: 'completed', result: 'success', exit_code: '0', stdout: 'ok\n', stderr: '' });
  });
  result = await executeAtPaiza({ JUDGE_PAIZA_URL: 'https://runner.internal/', JUDGE_PAIZA_API_KEY: 'secret-key' }, 'cpp', 'code', '');
  assert.equal(result.statusId, 3);
  const customBody = new URLSearchParams(calls[0].options.body);
  assert.equal(customBody.get('api_key'), 'secret-key');
  assert.equal(customBody.get('language'), 'cpp');
} finally {
  globalThis.fetch = originalFetch;
}

console.log('judge fallback tests passed');
