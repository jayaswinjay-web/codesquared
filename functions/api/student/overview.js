import { json, bad } from '../_utils.js';
import { requireUser, publicUser } from '../_auth.js';
import { parseJsonArray, parseJsonObject } from '../_org.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) return bad('Database not configured.', 503);
  const auth = await requireUser(env, request);
  if (auth.error) return auth.error;
  const user = auth.user;

  const classRows = await env.DB.prepare(
    `SELECT c.id, c.name, c.subject, c.description, c.join_code, c.status, c.created_at,
            u.display_name AS teacher_name, u.username AS teacher_username,
            (SELECT COUNT(*) FROM class_members cm2 WHERE cm2.class_id = c.id AND cm2.role = 'student') AS student_count
     FROM class_members cm
     JOIN classes c ON c.id = cm.class_id
     JOIN users u ON u.id = c.teacher_id
     WHERE cm.user_id = ? AND cm.role = 'student' AND c.status = 'active'
     ORDER BY c.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  const classes = (classRows.results || []).map((c) => ({
    id: c.id, name: c.name, subject: c.subject || '', description: c.description || '',
    teacherName: c.teacher_name || c.teacher_username || '', joinCode: c.join_code,
    studentCount: Number(c.student_count || 0), createdAt: c.created_at
  }));

  const progressRow = await env.DB.prepare('SELECT solved_json, xp, streak, last_active_day FROM progress WHERE user_id = ?').bind(user.id).first();
  const solved = parseJsonObject(progressRow?.solved_json);

  let assignments = [];
  if (user.institutionId) {
    const rows = await env.DB.prepare(
      `SELECT a.*, c.name AS class_name FROM assignments a LEFT JOIN classes c ON c.id = a.class_id
       WHERE a.institution_id = ? AND (
         a.class_id IS NULL OR EXISTS (
           SELECT 1 FROM class_members cm WHERE cm.class_id = a.class_id AND cm.user_id = ? AND cm.role = 'student'
         )
       ) ORDER BY COALESCE(a.due_date, '9999-12-31') ASC, a.created_at DESC LIMIT 200`
    ).bind(user.institutionId, user.id).all();
    assignments = (rows.results || []).map((a) => {
      const problemIds = parseJsonArray(a.problem_ids_json);
      const solvedCount = problemIds.filter((pid) => Object.prototype.hasOwnProperty.call(solved, pid)).length;
      return {
        id: a.id, classId: a.class_id || null, className: a.class_name || null, title: a.title,
        description: a.description || '', problemIds, dueDate: a.due_date || null, createdAt: a.created_at,
        solvedCount, totalProblems: problemIds.length, completed: problemIds.length > 0 && solvedCount === problemIds.length
      };
    });
  }

  const subRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM submissions WHERE user_id = ?').bind(user.id).first();
  return json({
    ok: true,
    user: publicUser(user),
    classes,
    assignments,
    stats: {
      solvedCount: Object.keys(solved).length, xp: Number(progressRow?.xp || 0),
      streak: Number(progressRow?.streak || 0), submissions: Number(subRow?.n || 0)
    }
  });
}
