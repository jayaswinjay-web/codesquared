import { json, bad, readJson } from './_utils.js';
import { requireUser } from './_auth.js';

function parseObj(s) {
  try { const v = JSON.parse(s || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}

function parseLessons(s) {
  try {
    const v = JSON.parse(s || '[]');
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x) => typeof x === 'string' && /^l\d{2,3}$/.test(x)))].slice(0, 400);
  } catch { return []; }
}

function cleanSolved(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input).slice(0, 1000)) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(k)) continue;
    if (v && typeof v === 'object') {
      out[k] = {
        solvedAt: typeof v.solvedAt === 'string' ? v.solvedAt.slice(0, 40) : null,
        difficulty: typeof v.difficulty === 'string' ? v.difficulty.slice(0, 20) : '',
        title: typeof v.title === 'string' ? v.title.slice(0, 120) : ''
      };
    } else {
      out[k] = { solvedAt: null, difficulty: '', title: '' };
    }
  }
  return out;
}

function cleanBookmarks(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input).slice(0, 500)) {
    if (/^[a-zA-Z0-9_-]{1,40}$/.test(k) && v) out[k] = true;
  }
  return out;
}

function cleanActivity(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input).slice(0, 2000)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) out[k] = Math.max(0, Math.min(100000, Number(v) || 0));
  }
  return out;
}

/* Notes are private study notes keyed by problem id. An incoming empty string
 * (or null) deletes that note; absent keys leave existing notes untouched so
 * one-device saves and whole-progress sync both behave predictably. */
function applyNotes(existing, input) {
  const out = { ...existing };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [k, v] of Object.entries(input).slice(0, 500)) {
    if (!/^p\d{3,4}$/.test(k)) continue;
    if (v === null || v === '') { delete out[k]; continue; }
    if (typeof v === 'string') out[k] = v.slice(0, 4000);
  }
  return out;
}

function cleanLessonList(input) {
  if (!Array.isArray(input)) return null;
  return [...new Set(input.slice(0, 400).filter((x) => typeof x === 'string' && /^l\d{2,3}$/.test(x)))];
}

function mapProgress(row) {
  if (!row) return { solved: {}, bookmarks: {}, activity: {}, notes: {}, lessons: [], xp: 0, streak: 0, lastActiveDay: null };
  return {
    solved: parseObj(row.solved_json), bookmarks: parseObj(row.bookmarks_json), activity: parseObj(row.activity_json),
    notes: parseObj(row.notes_json), lessons: parseLessons(row.lessons_json),
    xp: Number(row.xp || 0), streak: Number(row.streak || 0), lastActiveDay: row.last_active_day || null
  };
}

const SELECT_COLUMNS = 'solved_json, bookmarks_json, activity_json, notes_json, lessons_json, xp, streak, last_active_day';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const row = await env.DB.prepare(`SELECT ${SELECT_COLUMNS} FROM progress WHERE user_id = ?`).bind(auth.user.id).first();
  return json({ ok: true, progress: mapProgress(row) });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const incoming = body.progress || {};
  const existingRow = await env.DB.prepare(`SELECT ${SELECT_COLUMNS} FROM progress WHERE user_id = ?`).bind(auth.user.id).first();
  const existing = mapProgress(existingRow);

  // Solved problems, XP, streaks and last-active dates are server-authoritative:
  // only an accepted verdict from /api/judge can update them. Browser sync may
  // merge bookmarks/activity and personal study data (notes and lessons read).
  const solved = existing.solved;
  const bookmarks = { ...existing.bookmarks, ...cleanBookmarks(incoming.bookmarks) };
  const activity = { ...existing.activity };
  for (const [k, v] of Object.entries(cleanActivity(incoming.activity))) {
    activity[k] = Math.max(Number(activity[k] || 0), v);
  }
  const notes = applyNotes(existing.notes, incoming.notes);
  const incomingLessons = cleanLessonList(incoming.lessons);
  const lessons = incomingLessons === null ? existing.lessons : incomingLessons;

  const xp = existing.xp;
  const streak = existing.streak;
  const last = existing.lastActiveDay;

  await env.DB.prepare(
    `INSERT INTO progress (user_id, solved_json, bookmarks_json, activity_json, notes_json, lessons_json, xp, streak, last_active_day, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET solved_json=excluded.solved_json, bookmarks_json=excluded.bookmarks_json,
       activity_json=excluded.activity_json, notes_json=excluded.notes_json, lessons_json=excluded.lessons_json,
       xp=excluded.xp, streak=excluded.streak, last_active_day=excluded.last_active_day, updated_at=datetime('now')`
  ).bind(
    auth.user.id, JSON.stringify(solved), JSON.stringify(bookmarks), JSON.stringify(activity),
    JSON.stringify(notes), JSON.stringify(lessons), xp, streak, last
  ).run();

  return json({ ok: true, progress: { solved, bookmarks, activity, notes, lessons, xp, streak, lastActiveDay: last } });
}
