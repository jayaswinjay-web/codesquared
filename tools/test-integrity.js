#!/usr/bin/env node
'use strict';

// Contract checks for the current trust boundary. These are source-level
// regression guards, not substitutes for live D1/API integration tests.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const progress = read('functions/api/progress.js');
assert.match(progress, /const xp = existing\.xp;/, 'progress must preserve server-stored XP');
assert.match(progress, /const streak = existing\.streak;/, 'progress must preserve server-stored streak');
assert.match(progress, /const last = existing\.lastActiveDay;/, 'progress must preserve server-stored last-active day');
assert.doesNotMatch(progress, /cleanSolved\(incoming\.solved\)/, 'progress must not accept browser-reported solves');
assert.doesNotMatch(progress, /Number\(incoming\.(?:xp|streak)\)/, 'progress must not trust browser XP or streak');
assert.doesNotMatch(progress, /incoming\.lastActiveDay/, 'progress must not trust browser activity dates');

const judge = read('functions/api/judge.js');
assert.match(judge, /requireUser\(env, request\)/, 'judge must require a signed-in learner');
assert.match(judge, /rateLimit\(env, 'judge:'/, 'judge must rate-limit submissions');
assert.match(judge, /data\/problems\.json/, 'judge must load the server copy of problem tests');
assert.match(judge, /status = 'accepted'|verdict = 'accepted'|finalVerdict = accepted/, 'judge must record accepted verdicts');
assert.match(judge, /applyAcceptedProgress/, 'judge must update verified progress on accepted verdicts');
assert.doesNotMatch(judge, /body\.tests|body\.expected/i, 'judge must never trust tests or expected output from the browser');

const leaderboard = read('functions/api/leaderboard.js');
assert.match(leaderboard, /rankingAvailable:\s*true/, 'leaderboard should publish verified rankings');
assert.match(leaderboard, /status = 'accepted'/, 'leaderboard must count only accepted judge verdicts');
assert.match(leaderboard, /FROM submissions s/, 'leaderboard verified counts must come from submissions');
assert.doesNotMatch(leaderboard, /rankingAvailable:\s*false/, 'leaderboard must not stay paused once judging exists');
assert.doesNotMatch(leaderboard, /ORDER BY COALESCE\(p\.xp/, 'leaderboard must not rank by client-reported XP');

if (fs.existsSync(path.join(root, 'tools/test-integrity.js'))) {
  console.log('Integrity checks passed: server-verified judging owns solves, XP, streaks and rankings.');
}
