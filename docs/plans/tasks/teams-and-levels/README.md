# teams-and-levels Teams and access levels (#165)

The first task of milestone 0.4.0, server mode only. Every later one asks the level function made here, so its rules are proved for every route before a screen is built. It covers TM-01, TM-02, TM-03.1 to TM-03.3, TM-03.7, TM-03.8, TM-04.1, TM-05.1 to TM-05.5 in `docs/plans/acceptance/05-sharing-teams.md` and DM-06.1 to DM-06.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue teams-and-levels part N from docs/plans/tasks/teams-and-levels/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/teams-and-levels` | 2026-12-27 |
| Branch | `feat/teams-and-levels` from `origin/develop` at `a303f2f8`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#165] summary` | 2026-12-27 |
| Pull request | #1110 (draft; part 10 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #165 (TM-01), with TM-02 to TM-05 and DM-06; part sub-issues #1100 to #1109 (label `part`) | 2026-12-27 |
| Criteria | TM-01, TM-02, TM-03.1 to TM-03.3, TM-03.7, TM-03.8, TM-04.1, TM-05.1 to TM-05.5, DM-06.1 to DM-06.3; TM-01.6 to TM-01.8 and TM-05.4 are ticked after later tasks (the table in `03-feature-scope.md`) (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/teams-and-levels`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#165] merge develop into feat/teams-and-levels"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/teams-and-levels/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The core is not part of this task: nothing in `crates/dbtablesketch-core/` changes.
- All JavaScript is at 829,769 of 830,000 bytes, so the first part with a screen has to raise `totalGzipBytes` in `performance-budgets.json`: take out what can go, then raise it by what is needed, with the numbers in Handoff (owner, 2026-12-24). `firstLoadGzipBytes` stays, and code of teams loads only on a server.
- Every rule about who may do what is the server's; a screen only hides what would be refused. Each refusal has a test that reads the database afterwards.
- 404 answers are equal byte for byte to the answer for an id that does not exist. No answer without the link says that an email has an account or an invitation.
- SQL exists twice (`sqlite.rs`, `postgres.rs`, both migration folders); the repository tests run on both. CI runs both.
- New screens go into the design preview and the app in one part, from shared components, without waiting for a look (owner, 2026-12-24). The static build requests none of these routes and its first load does not grow.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- Run no tests on the Mac, CI runs them (owner, 2026-12-27): no `cargo test`, no vitest, no `bun test`, no Playwright. Still write the tests. `cargo check`, clippy, `cargo fmt --check` and `bun run check` may stay, one at a time, with `cargo clean` when done. This goes before the local checks that the rules above, `docs/plans/tasks/README.md` and the part files name. Handoff says which tests have not run yet.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-tables.md` | opus | #1100 | The migration on both databases, every diagram personal as before (TM-03.8) |
| 2 | `part-02-one-function-for-levels.md` | opus | #1101 | A person's level from all its sources, asked by every diagram route (TM-03.2, TM-03.3) |
| 3 | `part-03-every-route-has-a-row.md` | opus | #1102 | The route table test for five levels and the instance admin (TM-03.1, TM-03.7) |
| 4 | `part-04-teams-and-roles.md` | opus | #1103 | Teams, members, their roles and leaving (TM-01.1, TM-01.7, TM-02.1 to TM-02.5) |
| 5 | `part-05-groups-and-grants.md` | opus | #1104 | User groups, default levels and grants on a diagram (TM-04.1, TM-05.1 to TM-05.5) |
| 6 | `part-06-diagrams-in-a-team.md` | opus | #1105 | Making, listing and deleting them, and what a deleted team or account takes along (TM-01.8, TM-01.9, TM-02.5, DM-06.2) |
| 7 | `part-07-invitations.md` | opus | #1106 | Links that let one person into a team, also without open sign-up (TM-01.2, TM-01.4 to TM-01.6) |
| 8 | `part-08-the-invitation-page.md` | opus | #1107 | `/invite` signed out and signed in, in the preview and the app (TM-01.3) |
| 9 | `part-09-team-settings.md` | opus | #1108 | `/settings/teams` and one team's page for three roles (TM-02.6) |
| 10 | `part-10-the-place-switcher.md` | opus | #1109 | Personal and teams on the dashboard, where to save, and the pull request ready (DM-06.1, DM-06.3) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 The tables (2026-12-27; its PostgreSQL run in CI passed)
- [x] Part 2 One function for levels (2026-12-27; CI on its commit still open)
- [ ] Part 3 Every route has a row
- [ ] Part 4 Teams and roles
- [ ] Part 5 Groups and grants
- [ ] Part 6 Diagrams in a team
- [ ] Part 7 Invitations
- [ ] Part 8 The invitation page
- [ ] Part 9 Team settings
- [ ] Part 10 The place switcher

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/teams-and-levels`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the tables of `06-data-model.md` (Teams and access) are all made in this task's one migration, also those a later task fills (`folders`, `embed_tokens`). Reason: `03-feature-scope.md` says so, and one change of `diagrams` is safer than three.
- D3 (2026-12-27, adviser): folders, guests, moving a diagram and the read-only editor are not built here. Reason: `people-and-guests` and `places-and-folders` have them.
- D4 (2026-12-27, adviser): the rule against tests on the laptop is in `AGENTS.md` and `docs/plans/tasks/README.md` from this branch on. Reason: the owner's rule of 2026-12-27; every session reads those files.

## Handoff

- Done: parts 1 and 2. `features/access/` holds the levels: `AccessLevel` (view, comment, edit, admin; no level is `None`), `LevelCheck::judge` (the one refusal: 404 as for an unknown id, 403 `forbidden` when too low), the port `AccessRepository` and `AccessService::require_level`. One query reads every source on both databases, `diagram_levels_sql!` in `infrastructure/db/mod.rs`.
- How a route asks: a read calls `require_level`, then reads by the diagram's id alone. A write hands a `LevelCheck` to the repository, and `begin_checked_write` in both adapters judges it in the write's own transaction; the refusal comes back as the error, so the outcomes have no `NotFound` any more.
- `access` is in `GET /api/diagrams/{diagram_id}` and in each entry of the list. The diagram's `ETag` has the level too, since it changes without a save. Deleting a version: one's own needs edit, another person's or one without an author needs admin. A version's author is who tagged it. On a diagram without a level the version routes now answer "No diagram has this id.", as for an unknown diagram.
- Checks: CI on part 1's commits: `server tests (PostgreSQL 15)` passed, so its migration runs there; nothing had to be fixed. For part 2 clippy, `cargo fmt --check` and `bun run check` passed on the laptop. Before the rule against tests on the Mac came, the server tests ran once there on SQLite: 366 of 367 passed, `tests/diagram_list.rs` was fixed, and it passed again with `diagram_levels.rs` and `sharing.rs`.
- **Tests that have not run yet: every server test on PostgreSQL with part 2's code**, and with them the row locks; the new PostgreSQL statements were only prepared, and the level query run, in an in-process PostgreSQL. The whole SQLite run was not repeated after the last fix, and no Playwright test has run on this code. CI on part 2's commits was still open at the end of the part.
- Checked by the adviser on 2026-12-27: part 2, from its commits; its tests on PostgreSQL were still open in CI.
- Left: parts 3 to 10.
- For part 3: read the check runs of part 2's commit first, above all `server tests (PostgreSQL 15)` (`tests/diagram_levels.rs`, above all the test of a grant that ends while a save waits). A body that breaks its rule is still refused before the level is asked on `PUT` of a diagram (422), on tagging a version and on the visibility, also for an unknown id, so the table test needs valid bodies. `AppError::Forbidden` now takes its message. `diagram_levels.rs` has a server with a team and groups to copy from.
- For parts 4 to 6: on PostgreSQL a write locks the diagram's row first and then, shared, the rows that gave the level (direct grant, group grant and membership, team membership). A request that takes access away needs no lock of its own, but one that deletes several of these in one transaction does it in this order: diagrams, direct grants, group grants, group members, team members. Another order can end in a deadlock, which PostgreSQL breaks with an error.
- For part 4: no foreign key ties `user_group_members` or a grant to `team_members`, so ending a membership deletes them in its own transaction. The level query trusts that: it does not ask whether a group's member is still in the team.
- For part 6: the list still has only Personal, where the level is always admin (set in both adapters' `list`); with teams it is worked out in the query.
- For later tasks: `embed_tokens.session_id` refers to `sessions.token_hash`, the only key `sessions` has. The table checks of `invitations` allow every role and level; that a guest gets view or comment only, and that nobody is invited as an owner, is for the service.
- Test helpers in `tests/common/test_database.rs`: `old_test_database(name, last_migration)` with `upgrade()`, `TestDatabase::refuses(sql)` and `TestDatabase::execute_uncommitted(sql, values)`, a statement in a transaction that stays open. A new test file that opens a database goes into `databaseTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`.
- Decisions: D1 to D4.
- Files: in `crates/dbtablesketch-server/`, `src/features/access/`, the repositories, services and handlers of `diagrams`, `versions` and `sharing`, `src/infrastructure/db/`, `tests/diagram_levels.rs`.
- Open questions: none.
