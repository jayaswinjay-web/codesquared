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
assert.doesNotMatch(progress, /Number\(incoming\.(?:xp|streak)\)/, 'progress must not trust browser XP or streak');
assert.doesNotMatch(progress, /incoming\.lastActiveDay/, 'progress must not trust browser activity dates');

const leaderboard = read('functions/api/leaderboard.js');
assert.match(leaderboard, /rankingAvailable:\s*false/, 'leaderboard must stay unavailable without verified judging');
assert.match(leaderboard, /leaderboard:\s*\[\]/, 'leaderboard must not publish unverified ranks');
assert.doesNotMatch(leaderboard, /ORDER BY COALESCE\(p\.xp/, 'leaderboard must not rank by client-reported XP');
assert.doesNotMatch(leaderboard, /status = 'solved'/, 'leaderboard must not treat client-reported submission statuses as verified');

console.log('Integrity checks passed: client progress cannot change server XP/streak and unverified scores are not ranked.');
