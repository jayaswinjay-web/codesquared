import { json, bad } from '../_utils.js';
import { requireUser } from '../_auth.js';
import { parseJsonObject } from '../_org.js';
import {
  mapBatch, mapAward, mapCertificate, loadProgressMap, matchesCriteria
} from '../_enterprise.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;

  const progressRow = await env.DB.prepare('SELECT solved_json, xp, streak, last_active_day FROM progress WHERE user_id = ?').bind(user.id).first();
  const solved = parseJsonObject(progressRow?.solved_json);
  const progress = { solved, xp: Number(progressRow?.xp || 0), streak: Number(progressRow?.streak || 0), lastActiveDay: progressRow?.last_active_day || null };

  const batchRows = await env.DB.prepare(
    `SELECT b.*, c.name AS class_name,
       (SELECT COUNT(*) FROM batch_members bm WHERE bm.batch_id = b.id) AS member_count,
       (SELECT COUNT(*) FROM awards a WHERE a.batch_id = b.id AND a.status = 'active') AS award_count,
       (SELECT COUNT(*) FROM certificates ce WHERE ce.batch_id = b.id AND ce.status = 'active') AS certificate_count
     FROM batches b JOIN batch_members bm ON bm.batch_id = b.id
     LEFT JOIN classes c ON c.id = b.class_id
     WHERE bm.user_id = ? ORDER BY b.created_at DESC LIMIT 100`
  ).bind(user.id).all();

  const awardRows = await env.DB.prepare(
    `SELECT a.*, d.code, d.name, d.description, d.category, d.tier,
            u.username, u.display_name, b.name AS batch_name
     FROM awards a JOIN award_definitions d ON d.id = a.definition_id
     JOIN users u ON u.id = a.user_id
     LEFT JOIN batches b ON b.id = a.batch_id
     WHERE a.user_id = ? AND a.status = 'active' ORDER BY a.issued_at DESC LIMIT 200`
  ).bind(user.id).all();

  const certRows = await env.DB.prepare(
    `SELECT c.*, u.username, u.display_name, i.name AS institution_name, b.name AS batch_name
     FROM certificates c JOIN users u ON u.id = c.user_id
     LEFT JOIN institutions i ON i.id = c.institution_id
     LEFT JOIN batches b ON b.id = c.batch_id
     WHERE c.user_id = ? AND c.status = 'active' ORDER BY c.issued_at DESC LIMIT 100`
  ).bind(user.id).all();

  const defRows = await env.DB.prepare(
    `SELECT d.*, (SELECT COUNT(*) FROM awards a WHERE a.definition_id = d.id AND a.status = 'active') AS issued_count
     FROM award_definitions d WHERE d.status = 'active'
       AND (d.institution_id IS NULL OR d.institution_id = ?)
     ORDER BY d.category, d.tier, d.name LIMIT 200`
  ).bind(user.institutionId || '').all();

  const defs = (defRows.results || []).map((d) => {
    let criteria = {};
    try { const v = JSON.parse(d.criteria_json || '{}'); if (v && typeof v === 'object') criteria = v; } catch (_) {}
    return {
      id: d.id, code: d.code, name: d.name, description: d.description || '',
      category: d.category, tier: d.tier, criteria,
      eligibility: matchesCriteria(progress, criteria)
    };
  });

  const progressMap = await loadProgressMap(env, [user.id]);
  return json({
    ok: true,
    progress,
    stats: {
      solvedCount: Object.keys(solved).length, xp: progress.xp, streak: progress.streak,
      batches: (batchRows.results || []).length,
      awards: (awardRows.results || []).length,
      certificates: (certRows.results || []).length
    },
    batches: (batchRows.results || []).map(mapBatch),
    awards: (awardRows.results || []).map(mapAward),
    certificates: (certRows.results || []).map(mapCertificate),
    definitions: defs,
    note: 'Medals, honours and awards are issued by your institution. Eligibility uses verified practice progress on your account; it is not a contest rating.'
  });
}
