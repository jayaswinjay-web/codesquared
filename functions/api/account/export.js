/* Export the signed-in user's data as one JSON document. */
import { json, bad } from '../_utils.js';
import { requireUser, publicUser, getInstitution } from '../_auth.js';
import { parseJsonArray, parseJsonObject } from '../_org.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;

  const [profile, progress, submissions, memberships, taught, identities, requests] = await Promise.all([
    env.DB.prepare('SELECT bio, country, github_url, website_url, leaderboard_visible, is_minor FROM profiles WHERE user_id = ?').bind(user.id).first(),
    env.DB.prepare('SELECT solved_json, bookmarks_json, activity_json, notes_json, lessons_json, xp, streak, last_active_day, updated_at FROM progress WHERE user_id = ?').bind(user.id).first(),
    env.DB.prepare('SELECT problem_id, lang, status, code, created_at FROM submissions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1000').bind(user.id).all(),
    env.DB.prepare(
      `SELECT c.id, c.name, c.subject, c.join_code, c.status, cm.role AS member_role, cm.joined_at,
              i.name AS institution_name
       FROM class_members cm JOIN classes c ON c.id = cm.class_id
       LEFT JOIN institutions i ON i.id = c.institution_id
       WHERE cm.user_id = ? ORDER BY cm.joined_at DESC LIMIT 200`
    ).bind(user.id).all(),
    env.DB.prepare('SELECT id, name, subject, join_code, status, created_at FROM classes WHERE teacher_id = ? ORDER BY created_at DESC LIMIT 200').bind(user.id).all(),
    env.DB.prepare('SELECT provider, email, created_at, last_login_at FROM user_identities WHERE user_id = ?').bind(user.id).all(),
    env.DB.prepare('SELECT requested_plan, organization_name, note, status, created_at FROM plan_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(user.id).all()
  ]);

  let institution = null;
  if (user.institutionId) {
    const inst = await getInstitution(env, user.institutionId);
    if (inst) institution = { id: inst.id, name: inst.name, slug: inst.slug, plan: inst.plan, status: inst.status };
  }

  const payload = {
    format: 'code-squared-account-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    user: publicUser(user),
    profile: {
      bio: profile?.bio || '', country: profile?.country || '',
      githubUrl: profile?.github_url || '', websiteUrl: profile?.website_url || '',
      leaderboardVisible: profile ? profile.leaderboard_visible !== 0 : true,
      isMinor: profile ? profile.is_minor !== 0 : false
    },
    institution,
    progress: progress ? {
      solved: parseJsonObject(progress.solved_json),
      bookmarks: parseJsonObject(progress.bookmarks_json),
      activity: parseJsonObject(progress.activity_json),
      notes: parseJsonObject(progress.notes_json),
      lessons: parseJsonArray(progress.lessons_json),
      xp: Number(progress.xp || 0), streak: Number(progress.streak || 0),
      lastActiveDay: progress.last_active_day || null, updatedAt: progress.updated_at || null
    } : { solved: {}, bookmarks: {}, activity: {}, notes: {}, lessons: [], xp: 0, streak: 0, lastActiveDay: null },
    submissions: (submissions.results || []).map((s) => ({
      problemId: s.problem_id, lang: s.lang, status: s.status, code: s.code, createdAt: s.created_at
    })),
    classMemberships: (memberships.results || []).map((m) => ({
      classId: m.id, className: m.name, subject: m.subject || '', joinCode: m.join_code,
      classStatus: m.status, memberRole: m.member_role, joinedAt: m.joined_at, institutionName: m.institution_name || null
    })),
    classesTaught: (taught.results || []).map((c) => ({
      id: c.id, name: c.name, subject: c.subject || '', joinCode: c.join_code, status: c.status, createdAt: c.created_at
    })),
    ssoIdentities: (identities.results || []).map((i) => ({
      provider: i.provider, email: i.email, createdAt: i.created_at, lastLoginAt: i.last_login_at
    })),
    planRequests: (requests.results || []).map((r) => ({
      plan: r.requested_plan, organizationName: r.organization_name, note: r.note, status: r.status, createdAt: r.created_at
    })),
    note: 'Session tokens and password hashes are intentionally not included in this export.'
  };

  return json(payload, 200, { 'content-disposition': 'attachment; filename="code-squared-account-export.json"' });
}
