# people-and-guests People, groups and guests on a diagram (#170)

The second task of milestone 0.4.0's teams, server mode only. The server knows levels since `teams-and-levels`; this task gives them their screens and lets people outside the team in as guests. It covers TM-03.4 to TM-03.6, TM-04.2 to TM-04.7, TM-05.6, TM-06 and TM-07 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue people-and-guests part N from docs/plans/archive/people-and-guests/README.md.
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
- [x] Part 4 Guest invitations (2026-12-27; its tests have not run yet, see Handoff)
- [x] Part 5 What a guest can see (2026-12-27; its tests have not run yet, see Handoff)
- [x] Part 6 Manage access (2026-12-27; its tests have not run yet, see Handoff)
- [x] Part 7 Guests on screen (2026-12-27; its tests have not run yet, see Handoff)
- [x] Part 8 The groups page (2026-12-27; the pull request is marked ready once every check on its head commit has passed)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/people-and-guests`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the two parts in the browser come first. Reason: `email-sending` compiles the server at that time, and the read-only editor needs only `access`, which the server answers already.
- D3 (2026-12-27, adviser): a guest is a person with a direct grant on a diagram who is not in its team; there is no table or mark for guests. Reason: TM-06.6 has a guest become a member and back by nothing but their membership.
- D4 (2026-12-27, adviser): comment opens the same read-only editor as view, with another badge. Reason: discussions are a later task (D27).
- D5 (2026-12-27, part 2): a save answered 404 always says "You no longer have access to this diagram.", also when the diagram was deleted. Reason: the two answers are equal byte for byte. The texts for a card and for the editor's not found page name both.
- D6 (2026-12-27, part 3): the people and groups that can be added are not in the answer of `GET /api/diagrams/{diagram_id}/access`. It names `team_id`, and the dialog reads `GET /api/teams/{team_id}/members` and `/groups`. Reason: whoever has admin on a team's diagram is in the team, so row B1 lets them read both, and the list stays small.
- D7 (2026-12-27, part 3): the owner of a personal diagram and the team's owners and admins are `managers`, never `people`, also with a direct grant, which their entry then names as `granted_level`. Reason: one entry for each person, and no grant changes their level.
- D8 (2026-12-27, part 3): when two sources give the same level, the person's own grant is named, then Everyone, then the other groups by name. Reason: "from Everyone" is there to explain a level that the person's own entry does not give.
- D9 (2026-12-27, part 4): accepting an invitation to a diagram only raises a direct grant. A guest with view who accepts comment has comment, one with comment who accepts view keeps it, and a member's edit or admin stays. The owner of a personal diagram who accepts one to it uses it up and gets no grant. Reason: somebody who opens a link never loses anything by it, and lowering is for Manage access.
- D10 (2026-12-27, part 4): the answers of `POST /api/invitations/read` and `/accept` have `kind`, `team` or `diagram`; a team's other fields are as before. Reason: one link and one page for both, and the page has to know which it shows.
- D11 (2026-12-27, part 4): ending a membership also deletes the unused invitations for that person's email to the team's diagrams. Reason: the rule for the team's own invitations, so a kept link is no way back in.
- D12 (2026-12-27, adviser): a guest who leaves, and a guest whom an admin removes, also lose the diagram's unused invitations for their email, in the same transaction. Removing a team member's direct grant deletes none. Reason: the rule of D11, a kept link is no way back in; the admin can invite again, and a member keeps their team.
- D13 (2026-12-27, part 5): a group's number of diagrams is `diagram_count` in the list of groups for owners and admins only, and a plain member's answer has no such field. Reason: a member may not be able to open them all, and only who can delete a group needs it.
- D14 (2026-12-27, part 6): `totalGzipBytes` goes from 910,000 to 920,000. Reason: 915,667 bytes measured with this part, 909,120 before it (6,547 more); the static build has the dialog for the design preview only, and its first load is as it was, 174,673.
- D15 (2026-12-27, part 6): View access in Diagram settings says "Only people with access can open it" for Private, always. Reason: it does not read who has access, and "Only you can open it" is wrong for a team's diagram; Manage access knows, and says that only for a personal diagram without guests.
- D16 (2026-12-27, part 6): lowering one's own level asks first, as removing one's own entry does, and the list is read again after every change; when that read is refused, managing is over (TM-07.4's sentence). Reason: one rule for every way to lose admin, also when a group still gives it.
- D17 (2026-12-27, part 7): `totalGzipBytes` goes from 920,000 to 930,000. Reason: 925,043 bytes measured with this part, 915,667 before it (9,376 more), after the guests' own dialogs, the invitation's second kind and the cards of the design preview's Shared with me; the first load is 174,765 (92 more), within its budget.
- D18 (2026-12-27, part 7): Leave shows only under Shared with me, not by level. Reason: `GET /api/diagrams?shared=true` is exactly what a person can leave, and a card elsewhere belongs to a member or the owner, who get 403.
- D19 (2026-12-27, part 7): accepting an invitation to a diagram opens the diagram without a message. Reason: the diagram itself is the answer, and a person who is in the team by then does not find it under Shared with me.
- D20 (2026-12-27, part 8): `totalGzipBytes` goes from 930,000 to 950,000, once for the merge with `email-sending` and the groups page. Reason: 942,851 bytes measured, 938,068 after the merge without the groups page (4,783 more); the first load is 174,971, within its budget.
- D21 (2026-12-27, part 8): the members of a group are chosen in one dialog with a check box for each person and sent by Save, one request for each who joined or left. Reason: a group is mostly filled at once, and a request that fails leaves the dialog open over the group as it is then.

## Handoff

- Done: parts 1 to 8. Part 7 is the guests on screen, in the app and in the design preview: Guests with
  Invite a guest and Revoke in Manage access (`?show=sharing-team`), `/invite` for a diagram
  (`/design-preview/invitation/diagram-signed-out` and `/diagram-signed-in`), and Leave under Shared with
  me (`/design-preview/places/shared`). Format, lint and type checks pass, and the static build is
  within its budgets.
- Checked by the adviser on The adviser read part 7 in full (2026-12-27): the link shows once and only Done closes it, a refused invitation keeps what was typed, Leave shows only where a person is a guest, and a guest page names no team. One fault found that is older than this part, the history entry of /invite, see Handoff.
- Left: nothing in this plan. The adviser merges, ticks the criteria and folds.
- CI: the run of `345aea9a` was cancelled by part 8's first push with no failure so far, so the first
  results of part 7's browser tests are those of `72c0c856`. There every job passed but `server e2e`
  (363 of 364 tests): TM-06.4 pressed Download while the export dialog stood at PostgreSQL, its default for
  every diagram, and the diagram is MySQL. The test chooses MySQL now. On `62cc4239` that test passed and
  every other job too, but TM-04.7 ran out of its 30 seconds: a keyboard run and six axe scans of about 4
  seconds each on a slow runner. axe on Manage access is now a test for each theme, the guests' too.
- Part 8: `develop` with `email-sending` is merged in; `/invite` no longer keeps the token in the history
  entry (`placesKeeping` in `tests/server/account-steps.ts` checks it for both kinds); and
  `/settings/teams/<team id>/groups` is there with its preview (`/design-preview/teams/groups` and
  `/groups-member`), linked from the team's page.
- The pictures of Manage access, the invitation and the groups page were looked at. One fault, now fixed:
  no space after the comma between the names of who manages a diagram.
- The time of `server e2e`: its tests took 15.9 minutes on `72c0c856` and 9.3 on `develop` (`ba4e2ff8`).
  The 325 tests both have took 1.4 times as long, about the same in every file (quartiles 1.35 to 1.5),
  also on pages this task does not touch, and so did the builds before them: a slower runner. The 38
  new tests that passed are 274 of 1,806 seconds. Two workers run them; splitting the job is worth a task of its own.
- The groups page, in `features/teams/`: `team-groups.svelte` on `TeamGroupsState`, with
  `group-dialogs.svelte`. Tests: `tests/server/team-groups.spec.ts`, `tests/e2e/team-groups-preview.spec.ts`
  with the shared steps in `team-groups-pages.ts`, and `team-groups-state.svelte.test.ts`.
  `tests/e2e/people-pictures.spec.ts` takes the pictures of the task's screens.
- New tests in part 7: `tests/server/guests.spec.ts` (TM-06.1 to TM-06.5),
  `tests/e2e/manage-access-guests.spec.ts` with its steps in `manage-access-guests-pages.ts`, the two
  diagram states in `invitation-preview.spec.ts`, and unit tests in `access-client.test.ts`,
  `teams-client.test.ts`, `invitation-state.svelte.test.ts`, `people-access.svelte.test.ts`,
  `dashboard-state.svelte.test.ts` and `server-storage.test.ts`.
- Bundle: 942,851 bytes of a budget of 950,000 (D20).
- Manage access, in `features/sharing/`: `people-access-list.svelte` has the team's entries and
  `guest-access-list.svelte` the guests and open invitations; both draw `access-entry-row.svelte`.
  `invite-guest-dialog.svelte` is the form and then the link, with the teams' `invitation-link.svelte`.
  `PeopleAccess` has `teamEntries`, `guests`, `invitations`, `invite()` and `revoke()`.
- `OpenedInvitation` and `AcceptedInvitation` in `teams-client.ts` are told apart by `kind`;
  `InvitationState.accept()` and `onAccepted` replace `join()` and `onJoined`.
- Leave: `ServerStorage.leave()`, `DashboardState.leave()` and `leave-diagram-dialog.svelte`, which gives
  the focus to the card's menu button, or to the place switcher once the card is gone. After the last
  diagram the page says that nothing is shared, and a reload shows Personal.
- The changelog has a line for each part users notice, the groups page too.
- `TeamsClient.listGroups` answers `ListedUserGroup`: a `UserGroup` with `defaultLevel` and `diagramCount`, which is null for a plain member.
- New tests in part 5: `tests/guests.rs` (TM-06.3 to TM-06.6), TM-05.6 in `tests/user_groups.rs`, and
  a unit test in `grants/repository.rs`. The guest's tests take the routes below a diagram and a team
  from the route tables, so a new one joins by itself; every other `GET` of the API is a list in
  `tm_06_3_no_answer_outside_the_two_tables_tells_a_guest_about_the_team`, to which a new one is added.
- Tests of part 4: `tests/diagram_invitations.rs`, and `tests/invitations.rs` for both kinds. The page's
  steps for a diagram are in part 7's `guests.spec.ts`.
- The list of groups, for part 8: `GET /api/teams/{team_id}/groups` has `diagram_count` in each group
  for owners and admins (D13), Everyone's too. The answers of making and changing a group have none.
- A guest is told no name but a version's author and, by a link, who invited them. No code had to
  change for TM-06.3; the tests are there to keep it so.
- Invitations to a diagram, row A4, in `features/invitations/`:
  - `POST /api/diagrams/{diagram_id}/invitations` with `email` and `level`: 201 with `id`, `email`,
    `level`, `expires_at` and `link`; 422 `invalid_fields`, `invalid_level` or `guest_level`.
  - `DELETE /api/diagrams/{diagram_id}/invitations/{invitation_id}`: 204, also when there is none.
  - The pending ones are `invitations` in the access list, by email: `id`, `email`, `level`,
    `inviter_name`, `expires_at`. There is no `GET` of their own.
  - Read answers `kind`, `inviter_name`, `email`, `can_create_account`, and `diagram_name` with `level`
    for a diagram or `team_name` with `role` for a team. Accept answers `kind`, `id`, `name`, and for a
    diagram `level`, the level the person really has then, which can be above the invitation's.
  - `Invitation` has an `InvitationTarget`, `Team` or `Diagram`, with what its maker is there now;
    `is_open` is the one rule. In PostgreSQL accepting locks the diagram's team, then the diagram
    (`begin_with_team_of`, `lock_diagram` in `postgres.rs`), then reads the invitation again.
- A guest can have a second invitation pending, since inviting never says that somebody has access. It
  goes with their access (D12), so Manage access reads the list again after removing a guest.
- Test helpers: `tests/common/invitation_steps.rs` (`InvitedTo`, `BOTH_KINDS`, `owner_invites`,
  `member_accepts`), and `TeamServer::add_guest` and `everyone_group_id` in `tests/common/team_server.rs`.
- Not measured: the bundle sizes of part 2. Its banner is in the static build only for the design
  preview; the `js` job passed with it.
- The access list, `GET /api/diagrams/{diagram_id}/access`, row A4:
  - `team_id` (`null` for a personal diagram), `managers`, `people`, `groups` and `invitations`.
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
- From parts 1 and 2:
  - `DiagramStorageController.endedAccess` is `lowered`, `gone` or null, set by `endAccess()`. It is
    cleared only when the diagram is loaded from the server again. The editor's `isChangeAllowed()`
    reads it before the level, so a raised level needs a reload (RT-04.3 changes that later).
  - After a 403 the editor asks `ServerStorage.readLevel(id)`, which keeps this tab's revision, for the
    badge. `DiagramAccess.end()` hides Share and the badges after a 404.
  - `isLevelTooLow(error)` in `storage-adapter.ts` tells a 403 `forbidden` from other failures.
  - `DashboardDiagram.access` is the level; an answer that names none reads as view.
    `describeCardProblem()` has the words for a card whose access changed, Leave's too.
  - `allowedActionsOf()` also has `delete`. `DiagramSummary.isChangeAllowed` is false below edit, and
    Make a copy leaves such diagrams out as places to add to.
  - `SharingClient.isOwnDiagram` is now `isOpenInEditorAllowed`; the server's 200 or 404 to `HEAD`
    already followed the level.
  - `tests/server/access-steps.ts` has `shareShopWithMember`, `grantLevel`, `removeLevel` and `readTeamId`.
  - From part 1: `ServerStorage.levelOf(id)` has the level of the last load, `access.allowed` the rule,
    and `takeAccess()` in `diagram-editor.svelte` copies the first to the second. A tab opened below edit
    takes no tab lock. A recovery draft is still offered below edit, to copy or export.
- Decisions: D1 to D21.
- Files: those of parts 3 and 4 are named above; of part 2 `features/sharing/access-ended-banner.svelte`, `features/dashboard/describe-card-problem.ts`,
  `i18n/people-messages.ts`, `tests/e2e/access-ended-pages.ts` and the ones above. The preview shows the
  banner with `?show=access-lowered` and `?show=access-ended`.
- Open questions: none.
