/* Rated weekly contest helpers: deterministic weekly problem set, 45-minute
 * attempt window, server-computed score from accepted judge submissions, and
 * a simple practice rating (1200 start; delta scaled from -15 to +45). */
import { uid } from './_utils.js';
import { DIFFICULTY_POINTS, pointsFor, sqlNow, parseSqlUtc, acceptedInWindow, scoreForSolved, maxScoreFor } from './_scoring.js';
import problems from '../../data/problems.json';

const PROBLEM_MAP = new Map((Array.isArray(problems) ? problems : []).map((p) => [p.id, p]));
export const CONTEST_DURATION_MINUTES = 45;

export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - (d.getUTCDay() || 7) + 1);
  monday.setUTCHours(0, 0, 0, 0);
  return { year: d.getUTCFullYear(), week, monday };
}

export function contestProblemsByKey(key) {
  const list = Array.isArray(problems) ? problems : [];
  if (!list.length) return [];
  const start = hashStr('weekly:' + key) % list.length;
  const step = 7;
  const out = [];
  let i = start;
  let guard = 0;
  while (out.length < Math.min(5, list.length) && guard < list.length * 2) {
    const p = list[i % list.length];
    if (p && !out.some((x) => x.id === p.id)) out.push(p);
    i += step;
    guard += 1;
  }
  return out.map((p) => ({
    id: p.id, title: p.title, difficulty: p.difficulty, topics: p.topics || [],
    points: pointsFor(p.difficulty)
  }));
}

export function contestInfo(now = new Date()) {
  const info = isoWeek(now);
  const key = String(info.year) + '-w' + String(info.week);
  const monday = info.monday;
  const nextMonday = new Date(monday.getTime() + 7 * 86400000);
  const set = contestProblemsByKey(key);
  return {
    year: info.year,
    week: info.week,
    key,
    label: info.year + ' · week ' + info.week,
    startsAt: sqlNow(monday),
    endsAt: sqlNow(nextMonday),
    durationMinutes: CONTEST_DURATION_MINUTES,
    problems: set,
    maxScore: set.reduce((n, p) => n + p.points, 0)
  };
}

function mapAttempt(row, info, active, live) {
  if (!row) return null;
  const score = live != null ? live.score : Number(row.score || 0);
  const solvedCount = live != null ? live.solvedCount : Number(row.solved_count || 0);
  return {
    id: row.id,
    contestKey: row.contest_key,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    active: !!active,
    finishedAt: row.finished_at || null,
    score,
    solvedCount,
    maxScore: info.maxScore,
    ratingBefore: row.rating_before == null ? null : Number(row.rating_before),
    ratingAfter: row.rating_after == null ? null : Number(row.rating_after),
    ratingDelta: row.rating_delta == null ? null : Number(row.rating_delta)
  };
}

async function liveScore(env, userId, info, attempt) {
  const solved = await acceptedInWindow(env, userId, info.problems.map((p) => p.id), attempt.started_at, attempt.ends_at);
  return { score: scoreForSolved(solved, info.problems), solvedCount: solved.size };
}

export async function finalizeAttempt(env, attempt, info, now = new Date()) {
  if (!attempt) return null;
  if (attempt.rating_after != null) return attempt;
  const ends = parseSqlUtc(attempt.ends_at);
  const effectiveEnd = now.getTime() < ends.getTime() ? now : ends;
  const endSql = sqlNow(effectiveEnd);
  const solved = await acceptedInWindow(env, attempt.user_id, info.problems.map((p) => p.id), attempt.started_at, endSql);
  const score = scoreForSolved(solved, info.problems);
  const solvedCount = solved.size;
  let ratingBefore = attempt.rating_before == null ? null : Number(attempt.rating_before);
  if (ratingBefore == null) {
    const r = await env.DB.prepare('SELECT rating FROM contest_ratings WHERE user_id = ?').bind(attempt.user_id).first();
    ratingBefore = Number((r && r.rating) || 1200);
  }
  const maxScore = info.maxScore || 1;
  const delta = Math.round((score / maxScore) * 60 - 15);
  const ratingAfter = Math.max(800, ratingBefore + delta);
  const upd = await env.DB.prepare(
    `UPDATE contest_attempts
     SET ends_at = ?, finished_at = COALESCE(finished_at, ?), score = ?, solved_count = ?,
         rating_before = ?, rating_after = ?, rating_delta = ?
     WHERE id = ? AND rating_after IS NULL`
  ).bind(endSql, endSql, score, solvedCount, ratingBefore, ratingAfter, delta, attempt.id).run();
  if (upd.meta && upd.meta.changes) {
    await env.DB.prepare(
      `INSERT INTO contest_ratings (user_id, rating, peak_rating, contests_played, updated_at)
       VALUES (?,?,?,1,datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET rating = excluded.rating,
         peak_rating = MAX(contest_ratings.peak_rating, excluded.rating),
         contests_played = contest_ratings.contests_played + 1, updated_at = datetime('now')`
    ).bind(attempt.user_id, ratingAfter, ratingAfter).run();
  }
  const fresh = await env.DB.prepare('SELECT * FROM contest_attempts WHERE id = ?').bind(attempt.id).first();
  return fresh || attempt;
}

export async function finalizeDueAttempts(env, userId, now = new Date()) {
  const rows = await env.DB.prepare(
    "SELECT * FROM contest_attempts WHERE user_id = ? AND rating_after IS NULL AND ends_at <= ? ORDER BY created_at ASC LIMIT 50"
  ).bind(userId, sqlNow(now)).all();
  for (const row of rows.results || []) {
    const key = row.contest_key;
    const set = contestProblemsByKey(key);
    await finalizeAttempt(env, row, { problems: set, maxScore: maxScoreFor(set) }, now);
  }
}

export async function finalizeDueForContest(env, info, now = new Date()) {
  const rows = await env.DB.prepare(
    "SELECT * FROM contest_attempts WHERE contest_key = ? AND rating_after IS NULL AND ends_at <= ? ORDER BY created_at ASC LIMIT 200"
  ).bind(info.key, sqlNow(now)).all();
  for (const row of rows.results || []) {
    await finalizeAttempt(env, row, info, now);
  }
}

export async function getAttemptFor(env, userId, contestKey) {
  if (!userId) return null;
  return env.DB.prepare('SELECT * FROM contest_attempts WHERE user_id = ? AND contest_key = ?').bind(userId, contestKey).first();
}

export async function startAttempt(env, userId, info, now = new Date()) {
  const existing = await getAttemptFor(env, userId, info.key);
  if (existing) return existing;
  const startedSql = sqlNow(now);
  const maxEnd = new Date(now.getTime() + CONTEST_DURATION_MINUTES * 60000);
  const weekEnd = parseSqlUtc(info.endsAt);
  const end = maxEnd.getTime() > weekEnd.getTime() ? weekEnd : maxEnd;
  const id = uid();
  await env.DB.prepare(
    'INSERT INTO contest_attempts (id, user_id, contest_key, started_at, ends_at) VALUES (?,?,?,?,?)'
  ).bind(id, userId, info.key, startedSql, sqlNow(end)).run();
  return getAttemptFor(env, userId, info.key);
}

export async function getContestView(env, userId, now = new Date()) {
  const info = contestInfo(now);
  if (userId) await finalizeDueAttempts(env, userId, now);
  await finalizeDueForContest(env, info, now);
  let myAttempt = null;
  if (userId) {
    const row = await getAttemptFor(env, userId, info.key);
    if (row) {
      if (row.rating_after != null) {
        myAttempt = mapAttempt(row, info, false, null);
      } else {
        const ends = parseSqlUtc(row.ends_at);
        if (now.getTime() >= ends.getTime()) {
          const fresh = await finalizeAttempt(env, row, info, now);
          myAttempt = mapAttempt(fresh, info, false, null);
        } else {
          const live = await liveScore(env, userId, info, row);
          myAttempt = mapAttempt(row, info, true, live);
        }
      }
    }
  }
  const ratingRow = userId
    ? await env.DB.prepare('SELECT rating, peak_rating, contests_played FROM contest_ratings WHERE user_id = ?').bind(userId).first()
    : null;

  const standingRows = await env.DB.prepare(
    `SELECT a.id, a.user_id, a.score, a.solved_count, a.rating_after, a.rating_delta, a.finished_at,
            u.username, u.display_name
     FROM contest_attempts a
     JOIN users u ON u.id = a.user_id
     LEFT JOIN profiles pr ON pr.user_id = u.id
     WHERE a.contest_key = ? AND a.rating_after IS NOT NULL AND u.status = 'active'
       AND COALESCE(pr.leaderboard_visible, 1) = 1 AND COALESCE(pr.is_minor, 0) = 0
     ORDER BY a.score DESC, a.finished_at ASC, u.username ASC LIMIT 50`
  ).bind(info.key).all();
  const standings = (standingRows.results || []).map((r, i) => ({
    rank: i + 1,
    username: r.username,
    displayName: r.display_name || r.username,
    score: Number(r.score || 0),
    solvedCount: Number(r.solved_count || 0),
    ratingAfter: r.rating_after == null ? null : Number(r.rating_after),
    ratingDelta: r.rating_delta == null ? null : Number(r.rating_delta),
    badge: i === 0 ? 'Gold' : i === 1 ? 'Silver' : i === 2 ? 'Bronze' : null
  }));

  const ratingRows = await env.DB.prepare(
    `SELECT r.rating, r.peak_rating, r.contests_played, u.username, u.display_name
     FROM contest_ratings r JOIN users u ON u.id = r.user_id
     LEFT JOIN profiles pr ON pr.user_id = u.id
     WHERE u.status = 'active' AND COALESCE(pr.leaderboard_visible, 1) = 1 AND COALESCE(pr.is_minor, 0) = 0
     ORDER BY r.rating DESC, r.contests_played DESC, u.username ASC LIMIT 10`
  ).all();
  const ratings = (ratingRows.results || []).map((r, i) => ({
    rank: i + 1, username: r.username, displayName: r.display_name || r.username,
    rating: Number(r.rating || 1200), peakRating: Number(r.peak_rating || 1200), contestsPlayed: Number(r.contests_played || 0)
  }));

  return {
    ok: true,
    serverTime: now.toISOString(),
    contest: {
      key: info.key, label: info.label, year: info.year, week: info.week,
      startsAt: info.startsAt, endsAt: info.endsAt, durationMinutes: info.durationMinutes,
      problems: info.problems, maxScore: info.maxScore
    },
    signedIn: !!userId,
    myAttempt,
    myRating: ratingRow ? {
      rating: Number(ratingRow.rating || 1200), peakRating: Number(ratingRow.peak_rating || 1200),
      contestsPlayed: Number(ratingRow.contests_played || 0)
    } : null,
    standings,
    ratings
  };
}
