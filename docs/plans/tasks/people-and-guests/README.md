# people-and-guests People, groups and guests on a diagram (#170)

The second task of milestone 0.4.0's teams, server mode only. The server knows levels since `teams-and-levels`; this task gives them their screens and lets people outside the team in as guests. It covers TM-03.4 to TM-03.6, TM-04.2 to TM-04.7, TM-05.6, TM-06 and TM-07 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue people-and-guests part N from docs/plans/tasks/people-and-guests/README.md.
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
| Worktree | `worktrees/people-and-guests` | 2026-12-27 |
| Branch | `feat/people-and-guests` from `origin/develop` at `b2327e7e`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#170] summary` | 2026-12-27 |
| Pull request | #1146 (draft; part 8 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #170 (TM-06), with #167 (TM-03), #168 (TM-04), #169 (TM-05) and #171 (TM-07); part sub-issues #1138 to #1145 (label `part`) | 2026-12-27 |
| Criteria | TM-03.4 to TM-03.6, TM-04.2 to TM-04.7, TM-05.6, TM-06.1 to TM-06.6, TM-07.1 to TM-07.4, and TM-01.7, which waited for invitations to a diagram (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/people-and-guests`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#170] merge develop into feat/people-and-guests"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/people-and-guests/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The core is not part of this task: nothing in `crates/dbtablesketch-core/` changes.
- **Another task runs beside this one**: `email-sending` (`feat/email-sending`), in the server until its part 5. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it, since the laptop has 8 GB of memory; stop no process that is not yours. Touch the files both tasks share as little as possible: `state.rs`, `routes.rs`, `config.rs`, `tests/guards.rs`, `i18n/en.ts`, `performance-budgets.json`, `CHANGELOG.md`. New texts go into a file of their own, `apps/web/src/lib/i18n/people-messages.ts`.
- No migration: `0012_teams.sql` has every table. If one is needed all the same, say so in Handoff, since `email-sending` takes 0013.
- Every rule about who may do what is the server's; a screen only hides what would be refused. Each refusal has a test that reads the database afterwards.
- 404 answers are equal byte for byte to the answer for an id that does not exist. No answer without the link says that an email has an account or an invitation.
- A new route below a diagram or a team has its line in the route table, its example request and its line in `tests/guards.rs` (`docs/plans/archive/teams-and-levels/README.md`, Handoff, To add a diagram route). A new source of a level goes into both level queries.
- SQL exists for SQLite and PostgreSQL; CI runs the repository tests on both.
- New screens go into the design preview and the app in one part, from shared components, without waiting for a look (owner, 2026-12-24). The static build requests none of these routes and its first load does not grow.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-read-only-editor.md` | opus | #1138 | `/d/<id>` with view or comment, and with edit (TM-03.4) |
| 2 | `part-02-when-access-ends.md` | opus | #1139 | A save that is refused, and the dashboard's cards by level (TM-03.5, TM-03.6) |
| 3 | `part-03-the-access-list.md` | opus | #1140 | Who has access, on the server, and who may change it (TM-04.2, TM-04.3, TM-04.6, TM-07.1 to TM-07.3) |
| 4 | `part-04-guest-invitations.md` | opus | #1141 | Links that let one person open one diagram (TM-06.1, TM-06.2, TM-01.7) |
| 5 | `part-05-what-a-guest-can-see.md` | opus | #1142 | The limits of a guest, leaving, joining the team (TM-06.3 to TM-06.6), and a group's number of diagrams (TM-05.6) |
| 6 | `part-06-manage-access.md` | opus | #1143 | People and groups in the dialog (TM-04.3 to TM-04.5, TM-04.7, TM-07.4) |
| 7 | `part-07-guests-on-screen.md` | opus | #1144 | Inviting a guest, their invitation page and Shared with me (TM-06.1, TM-06.2, TM-06.4, TM-06.5) |
| 8 | `part-08-the-groups-page.md` | opus | #1145 | `/settings/teams/<team id>/groups`, and the pull request ready (TM-05.6) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 The read-only editor (2026-12-27; its tests have not run yet, see Handoff)
- [x] Part 2 When access ends (2026-12-27; its tests have not run yet, see Handoff)
- [x] Part 3 The access list (2026-12-27; its tests have not run yet, see Handoff)
- [ ] Part 4 Guest invitations
- [ ] Part 5 What a guest can see
- [ ] Part 6 Manage access
- [ ] Part 7 Guests on screen
- [ ] Part 8 The groups page

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/people-and-guests`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the two parts in the browser come first. Reason: `email-sending` compiles the server at that time, and the read-only editor needs only `access`, which the server answers already.
- D3 (2026-12-27, adviser): a guest is a person with a direct grant on a diagram who is not in its team; there is no table or mark for guests. Reason: TM-06.6 has a guest become a member and back by nothing but their membership.
- D4 (2026-12-27, adviser): comment opens the same read-only editor as view, with another badge. Reason: discussions are a later task (D27).
- D5 (2026-12-27, part 2): a save answered 404 always says "You no longer have access to this diagram.", also when the diagram was deleted. Reason: the two answers are equal byte for byte. The texts for a card and for the editor's not found page name both.
- D6 (2026-12-27, part 3): the people and groups that can be added are not in the answer of `GET /api/diagrams/{diagram_id}/access`. It names `team_id`, and the dialog reads `GET /api/teams/{team_id}/members` and `/groups`. Reason: whoever has admin on a team's diagram is in the team, so row B1 lets them read both, and the list stays small.
- D7 (2026-12-27, part 3): the owner of a personal diagram and the team's owners and admins are `managers`, never `people`, also with a direct grant, which their entry then names as `granted_level`. Reason: one entry for each person, and no grant changes their level.
- D8 (2026-12-27, part 3): when two sources give the same level, the person's own grant is named, then Everyone, then the other groups by name. Reason: "from Everyone" is there to explain a level that the person's own entry does not give.

## Handoff

- Done: parts 1 to 3. Part 3 is the server's list of who has access and the rule for guests in grants.
  `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` pass.
- Checked by the adviser on part 3, from its commit and its Handoff; its tests had not run in CI yet, and the adviser reads the code while part 4 runs
- Left: parts 4 to 8.
- **CI is still open** on part 3's commit, and none of its tests has run. Part 4 reads the check runs
  first. On `6fe3eae4`, where part 3 began, no check had failed, but `js`, `server e2e`, every `e2e`
  shard, `performance` and `docker image` had not finished, and part 3's push may have cancelled them.
  So the tests of parts 1 and 2 may have their first result on part 3's commit too.
- New tests in part 3: `tests/diagram_access_list.rs` (TM-04.3, TM-07.1, TM-07.3), cases in
  `diagram_grants.rs` (TM-04.2, TM-04.6, a guest's levels), `diagram_route_levels.rs` and
  `team_route_roles.rs` (TM-07.2), and unit tests in `grants/access_list.rs` and `grants/repository.rs`.
- Not measured: the bundle sizes of part 2. Its banner is in the static build only for the design
  preview; watch `totalGzipBytes` in the `js` job.
- The access list, `GET /api/diagrams/{diagram_id}/access`, row A4:
  - `team_id` (`null` for a personal diagram), `managers`, `people` and `groups`.
  - A person has `user_id`, `name`, `email`, `is_guest`, `granted_level` (`null` without a direct
    grant), `level` (the real one) and `source`: `{"kind":"owner"}`, `{"kind":"team_role","role"}`,
    `{"kind":"grant"}` or `{"kind":"group","group_id","name"}`.
  - A group has `group_id`, `name`, `is_everyone` and `level`. People who have a level only by a group
    are not listed.
  - `AccessList` in `features/access/grants/access_list.rs` works it out from `StoredAccess`, which
    `GrantRepository::read_access` reads in one snapshot. **A new source of a level goes there too**,
    besides the two level queries.
- `PUT` of a grant: `GranteeStanding::check_level` in `grants/repository.rs` is the rule. A guest gets
  view or comment, else 422 `guest_level` (`AppError::GuestLevel`, with the message of TM-06.1); a
  stranger gets 422 `not_in_team`. Only an invitation makes a guest.
- For part 4: use `AppError::GuestLevel` for `edit` and `admin`; add `invitations` to `StoredAccess`,
  `AccessList` and `AccessListBody`; add inviting a guest to the requests of the TM-07.1 test in
  `diagram_access_list.rs`, which TM-07.1 still lacks. TM-06.5 lacks revoking an invitation. The new
  routes are lines of `ROUTE_RULES`, so the TM-07.2 tests send them by themselves.
- For part 6: the search reads the team's members and groups (D6) and leaves out who is in the list.
  "Still can edit, from Everyone." is a person whose `level` is above `granted_level`.
- Test helpers: `TeamServer::add_guest` and `everyone_group_id` in `tests/common/team_server.rs`.
- For the screens (parts 6 and 7), from parts 1 and 2:
  - `DiagramStorageController.endedAccess` is `lowered`, `gone` or null, set by `endAccess()`. It is
    cleared only when the diagram is loaded from the server again. The editor's `isChangeAllowed()`
    reads it before the level, so a raised level needs a reload (RT-04.3 changes that later).
  - After a 403 the editor asks `ServerStorage.readLevel(id)`, which keeps this tab's revision, for the
    badge. `DiagramAccess.end()` hides Share and the badges after a 404.
  - `isLevelTooLow(error)` in `storage-adapter.ts` tells a 403 `forbidden` from other failures.
  - `DashboardDiagram.access` is the level; an answer that names none reads as view.
    `describeCardProblem()` has the words for a card whose access changed (part 7, Shared with me).
  - `allowedActionsOf()` also has `delete`. `DiagramSummary.isChangeAllowed` is false below edit, and
    Make a copy leaves such diagrams out as places to add to.
  - `SharingClient.isOwnDiagram` is now `isOpenInEditorAllowed`; the server's 200 or 404 to `HEAD`
    already followed the level.
  - `tests/server/access-steps.ts` has `shareShopWithMember`, `grantLevel`, `removeLevel` and `readTeamId`.
  - From part 1: `ServerStorage.levelOf(id)` has the level of the last load, `access.allowed` the rule,
    and `takeAccess()` in `diagram-editor.svelte` copies the first to the second. A tab opened below edit
    takes no tab lock. A recovery draft is still offered below edit, to copy or export.
- Decisions: D1 to D8.
- Files: those of part 3 are named above; of part 2 `features/sharing/access-ended-banner.svelte`, `features/dashboard/describe-card-problem.ts`,
  `i18n/people-messages.ts`, `tests/e2e/access-ended-pages.ts` and the ones above. The preview shows the
  banner with `?show=access-lowered` and `?show=access-ended`.
- Open questions: none.
