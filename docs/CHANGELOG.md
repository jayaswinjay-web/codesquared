# Changelog

## 2026-04-10
- Preserved existing browser playground (Python/C/C++/Java/Node/React/JTS).
- Added product website structure: landing + practice/problem + learn/contests/compete/interview/challenges/games/community/profile pages.
- Added local guest progress and playground handoff.
- Added 200-problem dataset and 120-lesson dataset.
- Added D1-backed auth/progress/profile/submissions APIs.
- Added enterprise foundation: roles, admin console, institutions, invites, plan requests, audit log, settings, teacher classes/rosters/assignments, student panel, and config-dependent SSO endpoints.
- Added standalone compiler site (`playground-site`) for `playgroundofcodesquared.pages.dev`.
- Pointed main-site playground links to the standalone compiler while keeping same-origin `/playground` embeds for problem/lesson/challenge/game workspaces.
