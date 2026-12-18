import { json, bad, readJson } from '../_utils.js';
import { requireUser, getInstitution, checkSeatAvailable, planLimits, audit, getPublicUserById } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;
  if (user.role !== 'student') {
    return bad('Only student accounts can join a class with a join code. Staff accounts manage classes from the teacher panel.', 403);
  }
  const body = await readJson(request);
  if (!body) return bad('Invalid JSON body.');
  const joinCode = String(body.joinCode || body.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  if (!joinCode) return bad('Enter the class join code from your teacher.');

  const cls = await env.DB.prepare(
    `SELECT c.*, u.display_name AS teacher_name, u.username AS teacher_username
     FROM classes c JOIN users u ON u.id = c.teacher_id WHERE c.join_code = ? AND c.status = 'active'`
  ).bind(joinCode).first();
  if (!cls) return bad('No active class was found with that join code.', 404);
  const existing = await env.DB.prepare('SELECT 1 AS ok FROM class_members WHERE class_id = ? AND user_id = ?').bind(cls.id, user.id).first();
  if (existing) return bad('You are already enrolled in this class.', 409);

  const institution = await getInstitution(env, cls.institution_id);
  if (!institution) return bad('The institution for this class no longer exists.', 404);
  if (institution.status !== 'active') return bad('This institution is suspended.', 403);
  if (user.institutionId && user.institutionId !== institution.id) {
    return bad('This class belongs to another institution. Ask your teacher for an invitation or contact your administrator.', 409);
  }

  const limits = planLimits(institution.plan);
  if (limits.maxStudentsPerClass !== null && limits.maxStudentsPerClass !== undefined) {
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM class_members WHERE class_id = ? AND role = 'student'").bind(cls.id).first();
    if (Number(countRow?.n || 0) >= limits.maxStudentsPerClass) return bad('This class is full.', 409);
  }

  let movedInstitution = false;
  if (user.institutionId !== institution.id) {
    const seat = await checkSeatAvailable(env, institution);
    if (!seat.ok) return bad(seat.error, 409);
    await env.DB.prepare("UPDATE users SET institution_id = ?, role = 'student', updated_at = datetime('now') WHERE id = ?")
      .bind(institution.id, user.id).run();
    movedInstitution = true;
  }

  try {
    await env.DB.prepare("INSERT INTO class_members (class_id, user_id, role) VALUES (?, ?, 'student')").bind(cls.id, user.id).run();
  } catch (err) {
    if (/UNIQUE|constraint/i.test(String(err?.message || ''))) return bad('You are already enrolled in this class.', 409);
    throw err;
  }

  if (movedInstitution) {
    await audit(env, request, user, 'institution.joined', {
      institutionId: institution.id, targetType: 'institution', targetId: institution.id, details: { via: 'class_join_code', classId: cls.id }
    });
  }
  await audit(env, request, user, 'class.joined', {
    institutionId: institution.id, targetType: 'class', targetId: cls.id, details: { joinCode, classId: cls.id }
  });
  const updated = await getPublicUserById(env, user.id);
  return json({
    ok: true,
    user: updated,
    class: { id: cls.id, name: cls.name, subject: cls.subject || '', teacherName: cls.teacher_name || cls.teacher_username || '' }
  }, 201);
}
