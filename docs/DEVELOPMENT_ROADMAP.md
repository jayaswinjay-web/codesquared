# Development Roadmap

## Phase 1 (implemented)
- Preserved browser playground and runtimes.
- Product pages: landing/practice/problem/learn/contests/compete/interview/challenges/games/community/profile.
- 200 original problems and 200 full lessons (10 tracks × 20 lessons with exercises and quizzes).
- Compiler handoff and protected lesson/practice routes.
- D1 auth/progress/submissions with server-authoritative progress.
- Enterprise foundation: roles, admin console, institutions, teacher classes/rosters/assignments, student panel, batches, awards, certificates, plan requests, audit/settings, SSO endpoints (config-dependent).
- Standalone compiler site (`playgroundofcodesquared.pages.dev`).

## Phase 2 (implemented)
- Live production verification of auth/admin/class/batch/award/certificate flows on D1.
- Server-side judging via `/api/judge` with per-test verdicts; only accepted verdicts update solved problems, XP, streaks and leaderboard ranks.
- Lesson courses expanded to 10 tracks including C#, Node.js, React and JTS GO with runnable examples, exercises and interactive quizzes.
- C# browser runtime extended for arrays, typed catch clauses and exceptions.

## Phase 3 (config-dependent / next)
- Self-hosted or managed Judge0 endpoint for independent execution capacity (already configurable via `JUDGE_API_URL`/`JUDGE_FALLBACK_URL`).
- Real contest operations and moderation workflows.
- Real billing integration only when credentials and compliance are available.
- Transactional email delivery when a verified sender domain/provider is available.
- Turnstile keys and organization SSO credentials configured in Pages secrets.
