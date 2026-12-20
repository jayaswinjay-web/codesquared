// P1 role test matrix: guest, free, paid, student-India, instructor, organization admin,
// enterprise admin and platform admin — page access, API access, IDOR and privilege escalation.
const { test, expect } = require('@playwright/test');
const { BASE_URL, ACCOUNTS, login, logout, apiLogin } = require('./support/helpers');

async function openSession(browser, key) {
  const context = await browser.newContext();
  const data = await apiLogin(context.request, key);
  const call = (method, path, opts = {}) => context.request.fetch(BASE_URL + path, {
    method,
    headers: {
      Origin: BASE_URL,
      ...(opts.csrf ? { 'X-CSRF-Token': data.csrfToken } : {}),
      ...(opts.headers || {})
    },
    data: opts.data,
    maxRedirects: 0
  });
  return { context, call, data };
}

test.describe('P1 role matrix: guests', () => {
  test('guests can read public endpoints but get 401 on protected APIs', async ({ request }) => {
    const me = await request.get(BASE_URL + '/api/me');
    expect(me.status()).toBe(200);
    expect((await me.json()).user).toBeNull();
    const board = await request.get(BASE_URL + '/api/leaderboard');
    expect(board.status()).toBe(200);
    for (const [method, path] of [
      ['GET', '/api/profile'],
      ['GET', '/api/account/export'],
      ['GET', '/api/account/delete'],
      ['GET', '/api/progress'],
      ['GET', '/api/submissions'],
      ['GET', '/api/student/overview'],
      ['GET', '/api/teacher/classes'],
      ['GET', '/api/teacher/overview'],
      ['GET', '/api/institution/overview'],
      ['GET', '/api/institution/members'],
      ['GET', '/api/admin/overview'],
      ['GET', '/api/admin/users'],
      ['GET', '/api/admin/institutions'],
      ['GET', '/api/admin/audit'],
      ['GET', '/api/admin/settings'],
      ['GET', '/api/admin/invites'],
      ['POST', '/api/profile'],
      ['POST', '/api/account/delete']
    ]) {
      const res = await request.fetch(BASE_URL + path, {
        method,
        headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
        data: method === 'POST' ? {} : undefined,
        maxRedirects: 0
      });
      expect(res.status(), `${method} ${path} as guest`).toBe(401);
    }
  });
});

test.describe('P1 role matrix: learners (free, paid, student-India)', () => {
  test('all learner tiers have learner access and no staff/admin access', async ({ browser }) => {
    for (const [key, username] of [['free', 'e2e_free'], ['paid', 'e2e_paid'], ['india', 'e2e_india']]) {
      const { context, call } = await openSession(browser, key);
      try {
        const me = await (await call('GET', '/api/me')).json();
        expect(me.user.username, key).toBe(username);
        expect(me.user.role, key).toBe('student');
        expect(me.user.permissions, key).toEqual(['student']);
        expect((await call('GET', '/api/profile')).status(), `${key} profile`).toBe(200);
        expect((await call('GET', '/api/account/export')).status(), `${key} export`).toBe(200);
        expect((await call('GET', '/api/progress')).status(), `${key} progress`).toBe(200);
        expect((await call('GET', '/api/student/overview')).status(), `${key} student overview`).toBe(200);
        for (const path of [
          '/api/teacher/classes', '/api/teacher/classes/e2e-class-1', '/api/teacher/overview',
          '/api/institution/overview', '/api/institution/members',
          '/api/admin/overview', '/api/admin/users', '/api/admin/users/e2e-student',
          '/api/admin/institutions', '/api/admin/audit', '/api/admin/settings', '/api/admin/invites',
          '/api/admin/plan-requests', '/api/admin/awards', '/api/admin/certificates',
          '/api/admin/contact-requests'
        ]) {
          const res = await call('GET', path);
          expect(res.status(), `${key} GET ${path}`).toBe(403);
        }
        // Learner cannot change roles or invite anyone.
        const patch = await call('PATCH', '/api/admin/users/e2e-student', { csrf: true, data: { role: 'superadmin' } });
        expect([403, 404]).toContain(patch.status());
        const invite = await call('POST', '/api/admin/invites', { csrf: true, data: { role: 'student' } });
        expect(invite.status()).toBe(403);
      } finally {
        await context.close();
      }
    }
  });

  test('profile endpoints ignore userId parameters (no profile IDOR)', async ({ browser }) => {
    const victim = await openSession(browser, 'student2');
    const before = await (await victim.call('GET', '/api/profile')).json();
    const attacker = await openSession(browser, 'free');
    try {
      const read = await attacker.call('GET', '/api/profile?userId=e2e-student2');
      expect(read.status()).toBe(200);
      const readBody = await read.json();
      expect(readBody.user.username).toBe('e2e_free');
      expect(JSON.stringify(readBody)).not.toContain('e2e_student2');
      const write = await attacker.call('POST', '/api/profile', {
        csrf: true,
        data: {
          userId: 'e2e-student2', bio: 'changed-by-attacker', displayName: 'Attacker',
          country: '', githubUrl: '', websiteUrl: '', leaderboardVisible: true, isMinor: false
        }
      });
      expect(write.status()).toBe(200);
      // Attacker's own profile changed, victim's did not.
      const own = await (await attacker.call('GET', '/api/profile')).json();
      expect(own.profile.bio).toBe('changed-by-attacker');
      const after = await (await victim.call('GET', '/api/profile')).json();
      expect(after.profile.bio).toBe(before.profile.bio);
      expect(after.user.displayName).toBe(before.user.displayName);
      const exp = await attacker.call('GET', '/api/account/export?userId=e2e-student2');
      const expBody = await exp.json();
      expect(expBody.user.username).toBe('e2e_free');
    } finally {
      await attacker.context.close();
      await victim.context.close();
    }
  });
});

test.describe('P1 role matrix: instructor', () => {
  test('instructor manages own classes only and cannot reach admin or other institutions', async ({ browser }) => {
    const { context, call } = await openSession(browser, 'teacher');
    try {
      const list = await call('GET', '/api/teacher/classes');
      expect(list.status()).toBe(200);
      const listBody = await list.json();
      expect(listBody.classes.map((c) => c.id)).toContain('e2e-class-1');
      expect(listBody.classes.map((c) => c.id)).not.toContain('e2e-class-other');
      expect((await call('GET', '/api/teacher/classes/e2e-class-1')).status()).toBe(200);
      expect((await call('GET', '/api/teacher/classes/e2e-class-other')).status()).toBe(403);
      const patchOther = await call('PATCH', '/api/teacher/classes/e2e-class-other', { csrf: true, data: { name: 'Hacked' } });
      expect([403, 404]).toContain(patchOther.status());
      // Query-string institutionId cannot switch an org-bound user to another institution.
      const overview = await call('GET', '/api/institution/overview?institutionId=e2e-other');
      expect(overview.status()).toBe(200);
      expect((await overview.json()).institution.id).toBe('e2e-inst');
      const members = await call('GET', '/api/institution/members?institutionId=e2e-other');
      expect(members.status()).toBe(200);
      const memberNames = (await members.json()).members.map((m) => m.username);
      expect(memberNames).toContain('e2e_student');
      expect(memberNames).not.toContain('e2e_other_student');
      // Staff-only admin APIs stay closed.
      for (const path of ['/api/admin/overview', '/api/admin/users', '/api/admin/institutions', '/api/admin/audit', '/api/admin/invites', '/api/admin/settings', '/api/admin/contact-requests']) {
        expect((await call('GET', path)).status(), `instructor GET ${path}`).toBe(403);
      }
      const invite = await call('POST', '/api/admin/invites', { csrf: true, data: { role: 'student' } });
      expect(invite.status()).toBe(403);
      // Own export ignores userId.
      const exp = await (await call('GET', '/api/account/export?userId=e2e-student')).json();
      expect(exp.user.username).toBe('e2e_teacher');
    } finally {
      await context.close();
    }
  });
});

test.describe('P1 role matrix: organization admin', () => {
  test('org admin is scoped to own institution and cannot escalate privileges', async ({ browser }) => {
    const { context, call } = await openSession(browser, 'orgAdmin');
    try {
      const overview = await (await call('GET', '/api/admin/overview')).json();
      expect(overview.scope).toBe('institution');
      expect(overview.institution.id).toBe('e2e-inst');
      // User list is scoped to own institution even when another institutionId is requested.
      const usersRes = await call('GET', '/api/admin/users?institutionId=e2e-other');
      expect(usersRes.status()).toBe(200);
      const usersBody = await usersRes.json();
      expect(usersBody.scope).toBe('institution');
      expect(usersBody.users.length).toBeGreaterThan(0);
      expect(usersBody.users.every((u) => u.institutionId === 'e2e-inst')).toBe(true);
      // Cross-institution target access is denied.
      expect((await call('GET', '/api/admin/users/e2e-other-student')).status()).toBe(403);
      expect((await call('PATCH', '/api/admin/users/e2e-other-student', { csrf: true, data: { role: 'student' } })).status()).toBe(403);
      expect((await call('GET', '/api/teacher/classes/e2e-class-other')).status()).toBe(403);
      // Privilege escalation to superadmin or self-promotion is blocked.
      const escalate = await call('PATCH', '/api/admin/users/e2e-student', { csrf: true, data: { role: 'superadmin' } });
      expect(escalate.status()).toBe(403);
      const target = await (await call('GET', '/api/admin/users/e2e-student')).json();
      expect(target.user.role).toBe('student');
      const selfEscalate = await call('PATCH', '/api/admin/users/e2e-orgadmin', { csrf: true, data: { role: 'superadmin' } });
      expect([403, 404]).toContain(selfEscalate.status());
      const move = await call('PATCH', '/api/admin/users/e2e-student', { csrf: true, data: { institutionId: 'e2e-other' } });
      expect(move.status()).toBe(403);
      // Invites cannot cross institutions or grant admin roles.
      expect((await call('POST', '/api/admin/invites', { csrf: true, data: { institutionId: 'e2e-other', role: 'student' } })).status()).toBe(403);
      expect([400, 403]).toContain((await call('POST', '/api/admin/invites', { csrf: true, data: { role: 'superadmin' } })).status());
      expect([400, 403]).toContain((await call('POST', '/api/admin/invites', { csrf: true, data: { role: 'org_admin' } })).status());
      // Institution listings and audit stay scoped.
      const insts = await (await call('GET', '/api/admin/institutions')).json();
      expect(insts.institutions.map((i) => i.id)).toEqual(['e2e-inst']);
      const audit = await call('GET', '/api/admin/audit?institutionId=e2e-other');
      expect(audit.status()).toBe(200);
      const auditBody = await audit.json();
      for (const row of auditBody.events || auditBody.audit || []) {
        expect(row.institutionId === null || row.institutionId === undefined || row.institutionId === 'e2e-inst').toBe(true);
      }
      // Profile export ignores userId.
      const exp = await (await call('GET', '/api/account/export?userId=e2e-student2')).json();
      expect(exp.user.username).toBe('e2e_orgadmin');
    } finally {
      await context.close();
    }
  });
});

test.describe('P1 role matrix: enterprise admin and platform admin', () => {
  test('enterprise admin gets enterprise limits scoped to its own institution', async ({ browser }) => {
    const { context, call } = await openSession(browser, 'entOrgAdmin');
    try {
      const overview = await call('GET', '/api/institution/overview');
      expect(overview.status()).toBe(200);
      const body = await overview.json();
      expect(body.institution.id).toBe('e2e-ent');
      expect(body.institution.plan).toBe('enterprise');
      expect(body.limits.maxClassesPerTeacher).toBeNull();
      const users = await (await call('GET', '/api/admin/users?institutionId=e2e-inst')).json();
      expect(users.users.length).toBeGreaterThan(0);
      expect(users.users.every((u) => u.institutionId === 'e2e-ent')).toBe(true);
      expect((await call('GET', '/api/admin/users/e2e-student')).status()).toBe(403);
      expect((await call('GET', '/api/teacher/classes/e2e-class-1')).status()).toBe(403);
      const classes = await call('GET', '/api/teacher/classes');
      expect(classes.status()).toBe(200);
      expect((await classes.json()).plan).toBe('enterprise');
      // Even an enterprise admin cannot grant superadmin.
      expect([400, 403]).toContain((await call('POST', '/api/admin/invites', { csrf: true, data: { role: 'superadmin' } })).status());
      expect((await call('PATCH', '/api/admin/users/e2e-ent-student', { csrf: true, data: { role: 'superadmin' } })).status()).toBe(403);
    } finally {
      await context.close();
    }
  });

  test('platform admin sees platform scope and cross-institution tools', async ({ browser }) => {
    const { context, call } = await openSession(browser, 'superadmin');
    try {
      const overview = await call('GET', '/api/admin/overview');
      expect(overview.status()).toBe(200);
      const overviewBody = await overview.json();
      expect(overviewBody.scope).toBe('platform');
      expect(overviewBody.stats).toBeTruthy();
      const usersRes = await call('GET', '/api/admin/users?institutionId=e2e-other');
      expect(usersRes.status()).toBe(200);
      const usersBody = await usersRes.json();
      expect(usersBody.scope).toBe('platform');
      expect(usersBody.users.length).toBeGreaterThan(0);
      expect(usersBody.users.every((u) => u.institutionId === 'e2e-other')).toBe(true);
      const insts = await (await call('GET', '/api/admin/institutions')).json();
      const ids = insts.institutions.map((i) => i.id);
      for (const id of ['e2e-inst', 'e2e-other', 'e2e-ent']) expect(ids).toContain(id);
      expect((await call('GET', '/api/admin/audit')).status()).toBe(200);
      expect((await call('GET', '/api/admin/settings')).status()).toBe(200);
      expect((await call('GET', '/api/admin/plan-requests')).status()).toBe(200);
      expect((await call('GET', '/api/admin/users/e2e-other-student')).status()).toBe(200);
    } finally {
      await context.close();
    }
  });
});

test.describe('P1 role matrix: page access by role', () => {
  test('page shells are gated by session and role', async ({ page, browser }) => {
    // Guest: all protected pages redirect to login.
    for (const p of ['/profile', '/account', '/admin', '/institution', '/dashboard', '/student', '/subscription', '/batches', '/awards', '/certificate']) {
      const res = await page.request.get(BASE_URL + p, { maxRedirects: 0 });
      expect(res.status(), `guest ${p}`).toBe(302);
    }
    // Free learner: own pages 200, admin shell redirects away.
    await login(page, 'free');
    for (const p of ['/profile', '/account', '/institution', '/dashboard', '/student', '/subscription', '/batches', '/awards', '/certificate', '/practice', '/learn', '/leaderboard', '/compete']) {
      const res = await page.request.get(BASE_URL + p, { maxRedirects: 0 });
      expect(res.status(), `free ${p}`).toBe(200);
    }
    const freeAdmin = await page.request.get(BASE_URL + '/admin', { maxRedirects: 0 });
    expect(freeAdmin.status()).toBe(302);
    expect(new URL(freeAdmin.headers()['location'], BASE_URL).pathname).toBe('/profile');
    await logout(page);

    // Instructor: admin shell redirects away, institution page is 200.
    await login(page, 'teacher');
    const teacherAdmin = await page.request.get(BASE_URL + '/admin', { maxRedirects: 0 });
    expect(teacherAdmin.status()).toBe(302);
    expect(new URL(teacherAdmin.headers()['location'], BASE_URL).pathname).toBe('/profile');
    expect((await page.request.get(BASE_URL + '/institution', { maxRedirects: 0 })).status()).toBe(200);
    await logout(page);

    // Org admin and superadmin can open /admin.
    for (const key of ['orgAdmin', 'entOrgAdmin', 'superadmin']) {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await login(p, key);
      const res = await p.request.get(BASE_URL + '/admin', { maxRedirects: 0 });
      expect(res.status(), `${key} /admin`).toBe(200);
      expect((await p.request.get(BASE_URL + '/institution', { maxRedirects: 0 })).status(), `${key} /institution`).toBe(200);
      await ctx.close();
    }
  });
});
