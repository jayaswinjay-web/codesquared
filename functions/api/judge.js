/* Server-side verification for practice submissions.
 *
 * The browser never decides whether a solution passes. The signed-in learner's
 * source is executed against the server copy of the problem's test cases by an
 * isolated execution service. Only an accepted verdict records the solve,
 * awards XP and updates the streak.
 */
import { json, bad, readJson, uid } from './_utils.js';
import { requireUser, rateLimit } from './_auth.js';
import problems from '../../data/problems.json';
import { executeAtPaiza } from './_judge-paiza.js';

const PROBLEM_MAP = new Map((Array.isArray(problems) ? problems : []).map((p) => [p.id, p]));

const LANG_MAP = {
  python: { id: 100, label: 'Python' },
  javascript: { id: 97, label: 'Node.js' },
  c: { id: 103, label: 'C' },
  cpp: { id: 105, label: 'C++' },
  java: { id: 91, label: 'Java' },
  csharp: { id: 51, label: 'C#' }
};

const DIFFICULTY_XP = { Beginner: 10, Easy: 10, Medium: 20, Hard: 30, Expert: 40 };
const ACCEPTED_STATUS = 3;

function normalizeOutput(value) {
  return String(value == null ? '' : value)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

function parseObject(raw) {
  try {
    const value = JSON.parse(raw || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (_) {
    return {};
  }
}

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function verdictForStatus(statusId, statusDescription) {
  if (statusId === 6 || /compilation error/i.test(statusDescription)) return { verdict: 'compile_error', message: 'Compilation failed.' };
  if (statusId === 5 || /time limit/i.test(statusDescription)) return { verdict: 'time_limit', message: 'Time limit exceeded.' };
  if (statusId === 13) return { verdict: 'service_error', message: 'Execution service returned an internal error.' };
  if ([7, 8, 9, 10, 11, 12, 14].includes(statusId) || /runtime error/i.test(statusDescription)) return { verdict: 'runtime_error', message: 'Runtime error.' };
  return { verdict: 'wrong_answer', message: 'Output did not match.' };
}

function judgeTargets(env) {
  const targets = [];
  const primary = String(env.JUDGE_API_URL || (env.JUDGE_FALLBACK_URL ? '' : 'https://ce.judge0.com')).trim().replace(/\/+$/, '');
  if (primary) targets.push({ base: primary, key: String(env.JUDGE_API_KEY || '').trim() });
  const fallback = String(env.JUDGE_FALLBACK_URL || '').trim().replace(/\/+$/, '');
  if (fallback && !targets.some((t) => t.base === fallback)) {
    targets.push({ base: fallback, key: String(env.JUDGE_FALLBACK_API_KEY || '').trim() });
  }
  return targets;
}

async function executeAt(target, languageId, sourceCode, stdin) {
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json',
    'user-agent': 'CODE-SQUARED-Verifier/1.0'
  };
  if (target.key) headers['x-auth-token'] = target.key;

  // Public execution services intermittently return 502/503 or time out.
  // Retry a transient failure once before reporting an outage.
  let res = null;
  let transportError = false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    transportError = false;
    try {
      res = await fetch(target.base + '/submissions?base64_encoded=false&wait=true', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language_id: languageId,
          source_code: sourceCode,
          stdin: stdin == null ? '' : String(stdin),
          cpu_time_limit: 3,
          wall_time_limit: 8,
          memory_limit: 128000
        }),
        signal: AbortSignal.timeout(15000)
      });
    } catch (_) {
      res = null;
      transportError = true;
    }
    if (transportError || (res && (res.status === 429 || res.status >= 500))) {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      break;
    }
    break;
  }
  if (transportError || !res) {
    return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
  }
  if (res.status === 429) {
    return { serviceError: true, message: 'Verification service is busy. Try again shortly.' };
  }
  if (!res.ok) {
    return { serviceError: true, message: 'Verification service is temporarily unavailable.' };
  }
  let data;
  try {
    data = await res.json();
  } catch (_) {
    return { serviceError: true, message: 'Verification service returned an invalid response.' };
  }
  if (!data || typeof data !== 'object') {
    return { serviceError: true, message: 'Verification service returned an empty response.' };
  }
  return {
    statusId: Number(data.status && data.status.id ? data.status.id : 0),
    statusDescription: String((data.status && data.status.description) || ''),
    stdout: typeof data.stdout === 'string' ? data.stdout : '',
    stderr: typeof data.stderr === 'string' ? data.stderr : '',
    compileOutput: typeof data.compile_output === 'string' ? data.compile_output : '',
    message: typeof data.message === 'string' ? data.message : '',
    timeMs: Math.max(0, Math.round((Number(data.time) || 0) * 1000))
  };
}

async function executeOnce(env, lang, languageId, sourceCode, stdin) {
  const targets = judgeTargets(env);
  let lastError = null;
  for (const target of targets) {
    const result = await executeAt(target, languageId, sourceCode, stdin);
    if (!result.serviceError) return result;
    lastError = result;
  }
  const paiza = await executeAtPaiza(env, lang, sourceCode, stdin);
  if (!paiza.serviceError) return paiza;
  if (!lastError) lastError = paiza;
  return lastError || { serviceError: true, message: 'Verification service is temporarily unavailable.' };
}

async function recordSubmission(env, user, problem, lang, code, verdict, passed, total, runtimeMs) {
  const submissionId = uid();
  await env.DB.prepare(
    `INSERT INTO submissions
      (id, user_id, problem_id, lang, status, code, verdict, passed_tests, total_tests, runtime_ms)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).bind(
    submissionId, user.id, problem.id, lang, verdict, String(code).slice(0, 30000),
    verdict, passed, total, runtimeMs
  ).run();
  return submissionId;
}

async function applyAcceptedProgress(env, user, problem, lang, submissionId) {
  const row = await env.DB.prepare(
    'SELECT solved_json, bookmarks_json, activity_json, xp, streak, last_active_day FROM progress WHERE user_id = ?'
  ).bind(user.id).first();
  const solved = parseObject(row && row.solved_json);
  const bookmarks = parseObject(row && row.bookmarks_json);
  const activity = parseObject(row && row.activity_json);
  const now = new Date();
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86400000));
  const previous = solved[problem.id];
  const firstVerified = !previous || typeof previous !== 'object' || previous.verified !== true;

  let xp = Number((row && row.xp) || 0);
  if (firstVerified) xp += DIFFICULTY_XP[problem.difficulty] || 10;
  solved[problem.id] = {
    solvedAt: (previous && typeof previous === 'object' && previous.solvedAt) || now.toISOString(),
    verifiedAt: now.toISOString(),
    difficulty: problem.difficulty || '',
    title: problem.title || problem.id,
    verified: true,
    lang,
    submissionId
  };

  let streak = Number((row && row.streak) || 0);
  let lastActiveDay = (row && row.last_active_day) || null;
  if (lastActiveDay !== today) {
    streak = lastActiveDay === yesterday ? streak + 1 : 1;
    lastActiveDay = today;
  }
  activity[today] = Math.max(0, Number(activity[today] || 0)) + 1;

  await env.DB.prepare(
    `INSERT INTO progress (user_id, solved_json, bookmarks_json, activity_json, xp, streak, last_active_day, updated_at)
     VALUES (?,?,?,?,?,?,?,datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       solved_json = excluded.solved_json,
       bookmarks_json = excluded.bookmarks_json,
       activity_json = excluded.activity_json,
       xp = excluded.xp,
       streak = excluded.streak,
       last_active_day = excluded.last_active_day,
       updated_at = datetime('now')`
  ).bind(
    user.id, JSON.stringify(solved), JSON.stringify(bookmarks), JSON.stringify(activity),
    xp, streak, lastActiveDay
  ).run();

  return { solved, xp, streak, lastActiveDay };
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;

  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const problemId = String(body.problemId || '').trim();
  const lang = String(body.lang || '').trim().toLowerCase();
  const code = body.code == null ? '' : String(body.code);

  if (!/^[a-z0-9_-]{1,40}$/i.test(problemId)) return bad('Choose a valid problem.');
  if (!code.trim()) return bad('Write some code before submitting.');
  if (code.length > 30000) return bad('Source code is too long (maximum 30,000 characters).');
  const problem = PROBLEM_MAP.get(problemId);
  if (!problem) return bad('Problem not found.', 404);
  if (!Array.isArray(problem.supportedLanguages) || !problem.supportedLanguages.includes(lang)) {
    return bad('This language is not enabled for the selected problem.');
  }
  const tests = Array.isArray(problem.tests) ? problem.tests : [];
  if (!tests.length) return bad('This problem has no tests configured.', 503);
  const language = LANG_MAP[lang];
  if (!language) return bad('Verification is not available for this language.');

  const limited = await rateLimit(env, 'judge:' + auth.user.id, 40, 600);
  if (!limited.allowed) {
    return bad('Too many submissions. Try again shortly.', 429, { retryAfter: limited.retryAfter });
  }

  const results = [];
  let passedCount = 0;
  let runtimeMs = 0;
  let overall = 'accepted';
  let compileError = '';
  let firstError = '';

  for (let i = 0; i < tests.length; i += 1) {
    const test = tests[i] || {};
    const expected = test.output == null ? '' : String(test.output);
    const run = await executeOnce(env, lang, language.id, code, test.input == null ? '' : String(test.input));
    if (run.serviceError) return bad(run.message || 'Verification service is temporarily unavailable.', 503);
    runtimeMs += run.timeMs || 0;

    if (run.statusId === 6 || /compilation error/i.test(run.statusDescription)) {
      const detail = run.compileOutput || run.stderr || run.message || 'Compilation failed.';
      compileError = detail;
      results.push({ index: i + 1, passed: false, verdict: 'compile_error', stderr: detail, timeMs: run.timeMs || 0 });
      overall = 'compile_error';
      break;
    }

    const normalized = normalizeOutput(run.stdout);
    const expectedNorm = normalizeOutput(expected);
    const isAcceptedRun = run.statusId === ACCEPTED_STATUS || run.statusId === 4;
    if (isAcceptedRun && normalized === expectedNorm) {
      passedCount += 1;
      results.push({ index: i + 1, passed: true, verdict: 'accepted', timeMs: run.timeMs || 0 });
      continue;
    }

    if (!isAcceptedRun) {
      const mapped = verdictForStatus(run.statusId, run.statusDescription);
      if (mapped.verdict === 'service_error') return bad(mapped.message || 'Verification service is temporarily unavailable.', 503);
      if (overall === 'accepted' || overall === 'wrong_answer') overall = mapped.verdict;
      const detail = run.stderr || run.message || mapped.message;
      if (!firstError) firstError = detail;
      results.push({
        index: i + 1, passed: false, verdict: mapped.verdict,
        expected: expected, actual: run.stdout, stderr: detail, timeMs: run.timeMs || 0
      });
    } else {
      // Program ran successfully but output did not match the test case.
      if (overall === 'accepted') overall = 'wrong_answer';
      if (!firstError) firstError = 'Output did not match the expected result.';
      results.push({
        index: i + 1, passed: false, verdict: 'wrong_answer',
        expected: expected, actual: run.stdout, stderr: run.stderr || '', timeMs: run.timeMs || 0
      });
    }
  }

  const passedTests = passedCount;
  const totalTests = tests.length;
  const accepted = overall === 'accepted' && passedTests === totalTests;
  const finalVerdict = accepted ? 'accepted' : overall;

  const submissionId = await recordSubmission(
    env, auth.user, problem, lang, code, finalVerdict,
    passedTests, totalTests, runtimeMs
  );

  let progress = null;
  if (accepted) {
    progress = await applyAcceptedProgress(env, auth.user, problem, lang, submissionId);
  }

  return json({
    ok: true,
    submissionId,
    problemId: problem.id,
    lang,
    verdict: finalVerdict,
    accepted,
    passedTests,
    totalTests,
    runtimeMs,
    results,
    compileError: compileError || undefined,
    error: firstError || undefined,
    progress: progress || undefined
  });
}

export async function onRequestGet() {
  return bad('Use POST to submit a solution for verification.', 405);
}
