/* Last-resort server-side execution fallback for the verified judge.
 *
 * Used only when the configured Judge0-compatible endpoint(s) are unreachable
 * or return 5xx/429. Paiza's public runner API is called over HTTPS; verdicts
 * are still computed server-side from the problem's server copy of the tests.
 * Set JUDGE_DISABLE_PAIZA=1 to opt out, or JUDGE_PAIZA_URL/JUDGE_PAIZA_API_KEY
 * to point at a private runner.
 */
export const PAIZA_LANGS = {
  python: 'python3',
  javascript: 'javascript',
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  csharp: 'csharp'
};

const ACCEPTED_STATUS = 3;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeAtPaiza(env, lang, sourceCode, stdin) {
  const paizaLang = PAIZA_LANGS[lang];
  if (!paizaLang || String(env.JUDGE_DISABLE_PAIZA || '').trim() === '1') {
    return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
  }
  const base = String(env.JUDGE_PAIZA_URL || 'https://api.paiza.io').trim().replace(/\/+$/, '');
  const apiKey = String(env.JUDGE_PAIZA_API_KEY || 'guest').trim() || 'guest';
  const ua = 'CODE-SQUARED-Verifier/1.0';
  const form = (obj) => new URLSearchParams(obj).toString();

  let created;
  try {
    const res = await fetch(base + '/runners/create', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': ua },
      body: form({
        source_code: sourceCode,
        language: paizaLang,
        input: stdin == null ? '' : String(stdin),
        api_key: apiKey,
        longpoll: 'true',
        longpoll_timeout: '10'
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
    created = await res.json();
  } catch (_) {
    return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
  }
  const id = created && created.id ? String(created.id) : '';
  if (!id) return { serviceError: true, message: 'Verification service returned an empty response.' };

  const deadline = Date.now() + 15000;
  let completed = false;
  while (Date.now() < deadline) {
    await wait(300);
    try {
      const stRes = await fetch(base + '/runners/get_status?' + form({ id, api_key: apiKey }), {
        headers: { accept: 'application/json', 'user-agent': ua },
        signal: AbortSignal.timeout(8000)
      });
      if (!stRes.ok) {
        if (stRes.status === 429 || stRes.status >= 500) continue;
        break;
      }
      const st = await stRes.json();
      const status = String((st && st.status) || '');
      if (status === 'completed' || status === 'failed') { completed = true; break; }
    } catch (_) { /* keep polling until the deadline */ }
  }
  if (!completed) return { serviceError: true, message: 'Verification service is temporarily unavailable.' };

  let details;
  try {
    const dRes = await fetch(base + '/runners/get_details?' + form({ id, api_key: apiKey }), {
      headers: { accept: 'application/json', 'user-agent': ua },
      signal: AbortSignal.timeout(12000)
    });
    if (!dRes.ok) return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
    details = await dRes.json();
  } catch (_) {
    return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
  }
  if (!details || typeof details !== 'object' || String(details.status || '') !== 'completed') {
    return { serviceError: true, message: 'Verification service returned an invalid response.' };
  }
  const timeMs = Math.max(0, Math.round((Number(details.time) || 0) * 1000));
  if (details.build_result === 'failure') {
    return {
      statusId: 6,
      statusDescription: 'Compilation Error',
      stdout: '',
      stderr: '',
      compileOutput: String(details.build_stderr || details.build_stdout || 'Compilation failed.'),
      message: '',
      timeMs: 0
    };
  }
  const stderrText = String(details.stderr || '');
  const exitCode = details.exit_code == null ? '' : String(details.exit_code);
  const failed = details.result === 'failure' || (exitCode !== '' && exitCode !== '0');
  if (failed) {
    const isTimeout = /time limit|timed? ?out|killed/i.test(stderrText) || exitCode === '124' || exitCode === '137';
    return {
      statusId: isTimeout ? 5 : 11,
      statusDescription: isTimeout ? 'Time Limit Exceeded' : 'Runtime Error (NZEC)',
      stdout: String(details.stdout || ''),
      stderr: stderrText || 'Runtime error.',
      compileOutput: '',
      message: '',
      timeMs
    };
  }
  return {
    statusId: ACCEPTED_STATUS,
    statusDescription: 'Accepted',
    stdout: String(details.stdout || ''),
    stderr: stderrText,
    compileOutput: '',
    message: '',
    timeMs
  };
}
