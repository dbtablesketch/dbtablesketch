# teams-and-levels Teams and access levels (#165)

The first task of milestone 0.4.0, server mode only. Every later one asks the level function made here, so its rules are proved for every route before a screen is built. It covers TM-01, TM-02, TM-03.1 to TM-03.3, TM-03.7, TM-03.8, TM-04.1, TM-05.1 to TM-05.5 in `docs/plans/acceptance/05-sharing-teams.md` and DM-06.1 to DM-06.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue teams-and-levels part N from docs/plans/archive/teams-and-levels/README.md.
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
- All JavaScript is at 857,298 of 860,000 bytes after part 10 (`totalGzipBytes` in `performance-budgets.json`, raised in part 10, D21). A part that needs more takes out what can go first, then raises it by what is needed, with the numbers in Handoff (owner, 2026-12-24). `firstLoadGzipBytes` stays, and code of teams loads only on a server.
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
- [x] Part 2 One function for levels (2026-12-27; its PostgreSQL run in CI passed)
- [x] Part 3 Every route has a row (2026-12-27; its PostgreSQL run in CI passed)
- [x] Part 4 Teams and roles (2026-12-27; in CI every test but one passed on PostgreSQL, that test and three CodeQL findings were fixed at the start of part 5)
- [x] Part 5 Groups and grants (2026-12-27; CI on its commit still open)
- [x] Part 6 Diagrams in a team (2026-12-27; every check on `26092dfa` passed, `server e2e` too)
- [x] Part 7 Invitations (2026-12-27; in CI one of its tests failed on every database, since it counted a renewed session as a change; fixed at the start of part 8)
- [x] Part 8 The invitation page (2026-12-27; every check on `bf260442` passed, `server e2e` too, but the size of the Docker image, raised in part 9)
- [x] Part 9 Team settings (2026-12-27; CI on its commit still open)
- [x] Part 10 The place switcher (2026-12-27; the pull request is marked ready once every check on its commit passed)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/teams-and-levels`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the tables of `06-data-model.md` (Teams and access) are all made in this task's one migration, also those a later task fills (`folders`, `embed_tokens`). Reason: `03-feature-scope.md` says so, and one change of `diagrams` is safer than three.
- D3 (2026-12-27, adviser): folders, guests, moving a diagram and the read-only editor are not built here. Reason: `people-and-guests` and `places-and-folders` have them.
- D4 (2026-12-27, adviser): the rule against tests on the laptop is in `AGENTS.md` and `docs/plans/tasks/README.md` from this branch on. Reason: the owner's rule of 2026-12-27; every session reads those files.
- D5 (2026-12-27, part 4): leaving is `DELETE /api/teams/{team_id}/members/me`; `DELETE .../members/{user_id}` is removing, which needs admin also for one's own id. Reason: row B3 and row B5 stay two lines of the table, and TM-06.4 leaves a diagram at `/access/me` the same way.
- D6 (2026-12-27, part 5): `PUT` of a grant refuses everybody who is not in the diagram's team with `not_in_team`, one body for a person with an account, one without, a group of another team and an unknown one. TM-04.2 also lets a guest be named; until `people-and-guests` makes guests, one is refused too, so nobody raises a guest to edit. Reason: `guest_level` (TM-06.5) belongs to that task.
- D7 (2026-12-27, part 5): the function that gives a team's new diagram its grants is `DiagramRepository::create` with `NewDiagram.team_id`, not one of its own. Reason: the diagram and its grants belong in one transaction, which part 6 needs anyway.
- D8 (2026-12-27, part 6): row B2 has no line in `TEAM_ROUTE_RULES`; `tests/team_diagrams.rs` sends `POST /api/diagrams?team_id=` with every role. Reason: the table holds routes below one team, and this one is not. Folders (`places-and-folders`) are below a team and need the row.
- D9 (2026-12-27, part 6): deleting an account that would leave teams without an owner answers `last_owner` with `teams`, a list of names, beside `code` and `message`; leaving a team answers `last_owner` without it. Reason: TM-01.9 asks for the names, and whoever leaves knows the team.
- D10 (2026-12-27, part 7): inviting an email that is in the team already answers as for any other, and accepting it uses it up and leaves the person's role as it is. Ending a membership also deletes the team's invitations for that person's email. Reason: one answer for every email, and a link somebody kept is no way back in after a removal.
- D11 (2026-12-27, part 7): an owner cannot be invited: the role `owner` answers 422 `invalid_role`, with a message of its own. Reason: TM-01.2 names member and admin, and only an owner makes an owner (B6).
- D12 (2026-12-27, part 7): signing up with an invitation does not use it up; joining is a second request. Reason: TM-01.3 has Join after either Sign in or Create account.
- D13 (2026-12-27, part 7): the pending invitations are those that work now. One whose maker is a member again is not listed, and is back when they are an admin again. Reason: one rule, `TeamInvitation::is_open`, for the list, the page and accepting.
- D14 (2026-12-27, part 7): `totalGzipBytes` from 830,000 to 840,000. Reason: the switch of `invitations_create_accounts` makes it 830,032 (829,787 before), and parts 8 to 10 bring the screens.
- D15 (2026-12-27, part 8): the states of the invitation page in the preview have addresses of their own, `/design-preview/invitation/<state>`, not `?show=`. Reason: the other preview pages outside the editor have it so.
- D16 (2026-12-27, part 8): the page has Not now, which forgets the token in this tab; the link itself still works. Reason: the part asks that the token goes when the person says no, and a refusal the server stores is in no criterion.
- D17 (2026-12-27, part 9): the Docker image's `compressedBytes` from 17,670,000 to 19,490,000, by the rule of its `$comment` (measured plus about 10%, up to the next 10 kB). Reason: the image is 17,709,353 bytes on `539e8866`, 17,644,735 on `26092dfa` and 17,440,313 on `develop` (`a303f2f8`); no dependency was added, the binary has no symbols, and the design preview was in the image of `develop` too, so the growth is the code of teams and its app files.
- D18 (2026-12-27, part 9): `totalGzipBytes` from 840,000 to 850,000. Reason: 848,394 measured with the team pages, which the static build has for the design preview; 835,214 before.
- D19 (2026-12-27, part 9): an admin can rename the team on its page, which TM-02.6 does not list. Reason: row B5 has it, and the route has no other screen.
- D20 (2026-12-27, part 9): the dialog of deleting an account reads the members of the teams the person owns, instead of a member count in `GET /api/teams`. Reason: the server needs no change, and only those teams can go or lose their only owner.
- D21 (2026-12-27, part 10): `totalGzipBytes` from 850,000 to 860,000. Reason: 857,298 measured with the place switcher and the dialogs that ask where to save, which the static build has for the design preview; 848,394 before.
- D22 (2026-12-27, part 10): a new diagram that no dialog asks about goes to Personal: a driver link's, an opened file's or link's first save, and Save as a copy after a conflict. Reason: a team can see what is in it, so nothing lands there unasked.
- D23 (2026-12-27, part 10): an address that names a place does not reopen the diagram open last (PG-08.9); `/` does, also from another place than the one shown. Reason: DM-06.1 has a reload keep the place, and reopening is on by default.
- D24 (2026-12-27, part 10): the editor finds the place of the open diagram by asking the lists, the place shown last first. Reason: that is one request in the usual case, it covers Shared with me, and no answer has to say which team a diagram is in.

## Handoff

- Done: parts 1 to 10; the plan's work is done, and the adviser's checks, the merge and the fold are left.
- The places (part 10): `lib/storage/account-place.ts` has the type `AccountPlace` (Personal, a team, Shared with me), its query for `/api/diagrams` and the place this browser remembers (`dbtablesketch:dashboard-place`). In `features/dashboard/`: `place-switcher.svelte`, `place-address.ts` (`/?team=<id>`, `/?shared=true`, nothing for Personal), and `DashboardState.openPlace`, which shows Personal when the place is gone. `dashboard-start-page.svelte` follows the address with `window.location`, since `page.url` misses what `replaceState` changed. The preview is at `/design-preview/places/<state>` (`personal`, `team`, `no-teams`).
- Where to save (part 10): `account-place-field.svelte` in `features/diagrams/`, shown only to a person in a team, in the launchpad, Make a copy (dashboard and editor) and Save to account. `ServerStorage.creatingIn(teamId)` is the storage whose new diagrams go into that place. The New diagram dialog of the static build and `/draw` (`new-diagram-dialog.svelte`) keeps diagrams in the browser and asks nothing.
- `features/diagrams/account-places.ts` (loaded by `load-account-places.ts`, on a server only) has `listPlaceOfDiagram`, which Switch diagram, the palette, Open > This server and Make a copy's Add to a saved diagram read, and `readAccountPlaceChoices`.
- New team is `features/teams/new-team-dialog.svelte` now, shared by `/settings/teams` and the switcher.
- For `people-and-guests`: a card, and the list of diagrams a copy can be added to, offer Edit, Delete and the rest also below the level they need; the server refuses. The list answers `access`, which `DashboardDiagram` does not read yet. For `places-and-folders`: the folder joins `place-address.ts`.
- The team pages (part 9): `/settings/teams` and `/settings/teams/[teamId]`, with Teams in the settings navigation for everybody. In `apps/web/src/lib/features/teams/`: `team-list.svelte` and `team-settings.svelte` are what one sees, `team-dialogs.svelte` the dialogs, for the app and the preview; `team-list-state.svelte.ts` and `team-settings-state.svelte.ts` hold the steps, with their requests as functions; `team-list-start-page.svelte` and `team-settings-start-page.svelte` join them to the server; `load-team-pages.ts` keeps those two out of the static build. The preview is at `/design-preview/teams/<state>` (`list`, `no-teams`, `member`, `admin`, `owner`), its sample team in `design-preview/preview-team.ts`.
- What the settings pages have around them is `features/settings/settings-frame.svelte` now, taken out of the layout for the preview; `go-to-sign-in.ts` beside it is the way out when a session ended.
- A refusal `forbidden`, `not_found` or `last_owner` closes the dialog, stands on the page and reads the team again; any other one stays in the dialog. The invitation's link shows in a dialog that only Done closes.
- Deleting an account (TM-01.9): `teams-of-account.ts` says which teams go and which need another owner first; the dialog names both and cannot delete while there are any of the second kind.
- Invitations (part 7): `features/invitations/`. Below a team, row B5: `POST /invitations` with `email` and `role` (201 with `id`, `email`, `role`, `expires_at`, `link`; the only answer with the link), `GET /invitations` (`id`, `email`, `role`, `inviter_name`, `expires_at`, by email) and `DELETE /invitations/{invitation_id}` (204, also when there is none).
- The invitation page (part 8): `/invite`, open signed out and with `X-Robots-Tag: noindex` (`INVITATION_PAGE_PATH` in `src/routes.rs`). In `apps/web/src/lib/features/teams/`: `invitation-page.svelte` is what one sees, for the app and the preview; `invitation-state.svelte.ts` has the steps, with its requests as functions; `invitation-start-page.svelte` joins them to the server; `invitation-token.ts` keeps the token in `sessionStorage` over a reload and over `/login?next=%2Finvite`. `load-invitation-page.ts` keeps the server's page out of the static build.
- `lib/server-api/teams-client.ts` has `TeamsClient` with every request of the team pages, `listTeams` and `createTeam` among them; user groups and grants have none yet. After Join the page opens `/?team=<team id>`, the dashboard's address of the team, and a message says "You joined ...". The texts are `messages.invitationPage`.
- `tests/server/team-invitation-steps.ts` has `inviteThroughApi` (a team of the admin and an invitation with its link) and `teamEmails`. A route of the preview must not import from `features/design-preview/` itself, only what a loader imports, or a build without the preview still has it (`scripts/design-preview-flag.ts`).
- An invitation works by one pure rule, `TeamInvitation::is_open` in `invitation.rs` (not expired, its maker an owner or admin, not suspended). Accepting locks the team, reads the invitation again, judges it, deletes it and stores the membership in one transaction. SQL in `infrastructure/db/invitation_sql.rs`.
- The link starts with the public URL, else the request's `Origin`, else its host (`app_url.rs`). `random_token_text` in `session_service.rs` makes both kinds of token.
- The setting `invitations_create_accounts` is in the registry and on `/settings/instance` as "Accounts by invitation".
- Teams (part 4): `features/teams/`. `POST` and `GET /api/teams`; below a team `GET` and `PATCH ""`, `GET /members`, `DELETE /members/me`, `PATCH` and `DELETE /members/{user_id}`. A team answers `id`, `name`, `role` (of the person asking), a member `user_id`, `name`, `email`, `role`. New codes: `invalid_role` (422) and `last_owner` (409). `role.rs` has the pure rules: `TeamRole`, `RoleCheck::judge` (404 outside the team, 403 when too low) and `MemberChangeCheck::judge` (owners, the last owner).
- **To add a team route**: a line in `TEAM_ROUTE_RULES` (`features/teams/route_rules.rs`; rows `See` B1, `Leave` B3, `Manage` B5, `ManageOwners` B6), `TeamRouter` in `routes.rs`, a valid request in `example_request` of `tests/team_route_roles.rs`, and a line in `SIGNED_IN_API_ROUTES` of `tests/guards.rs`. `DiagramRouter` and `TeamRouter` are both the `RuledRouter` (`features/access/ruled_router.rs`).
- Team SQL is written once, in `infrastructure/db/team_sql.rs`, `group_sql.rs` and `grant_sql.rs` with `$1` placeholders, which SQLite takes too; `teams.rs`, `groups.rs` and `grants.rs` below `postgres/` and `sqlite/` run it. A write on a team starts with `begin_checked_team_write(role_check, team_id)`, on PostgreSQL `SELECT ... FOR UPDATE` on the team.
- User groups (part 5): `features/teams/groups/`. Below a team `GET` (B1) and `POST /groups`, `PATCH` and `DELETE /groups/{group_id}`, `PUT` and `DELETE /groups/{group_id}/members/{user_id}` (B5; 204, also when nothing changes). A group answers `id`, `name`, `default_level` (`null` for none), `is_everyone`; the list adds `member_user_ids` and has Everyone first. `PATCH` leaves a missing field as it is, and `null` for `default_level` is none. The pure rules are in `user_group.rs`; names are compared in Rust, with the team locked, so there is no unique index.
- Grants (part 5): `features/access/grants/`. `PUT` (200 with `user_id` or `group_id` and `level`) and `DELETE` (204) of `/api/diagrams/{diagram_id}/access/users/{user_id}` and `.../groups/{group_id}`, all row `Administer`. New codes: `invalid_level` and `not_in_team` (422), `group_name_taken` and `built_in_group` (409).
- Diagrams in a team (part 6): `POST /api/diagrams?team_id=<id>` makes one there, 404 `not_found` as for an unknown team when the person is not in it, also for a taken document id. `GET /api/diagrams` lists the person's own, with `?team_id=<id>` the team's they have a level on, with `?shared=true` those they are a guest on; both at once, a repeated or another value answers 422 `invalid_fields`. The place is `DiagramPlace` in `features/diagrams/repository.rs`.
- The list's SQL is once in `infrastructure/db/diagram_list_sql.rs`. **A new source of a level goes into `diagram_list_sql!` there and into `diagram_levels_sql!` in `db/mod.rs`**, or a list and an opened diagram disagree.
- Deleting a team (part 6): `DELETE /api/teams/{team_id}` with `confirmation`, row B6, 204; 422 `confirmation_mismatch` (`AppError::ConfirmationMismatch` takes its message) after the role is judged. `team_sql::DELETE_TEAM` deletes the diagrams, then the team, and the rest cascades: a new table of a team or a diagram needs `ON DELETE CASCADE`.
- Deleting an account (part 6): the rule is `judge_account_deletion` in `features/teams/account_deletion.rs`, the work in `account_deletion.rs` below `postgres/` and `sqlite/`. On PostgreSQL it locks the teams, the diagrams, the rows that give a level and the person last, and starts again when the person came into a team meanwhile.
- **Lock order**: a write that gives somebody something in a team (a membership, a new team diagram) locks the team's row first, before the diagram's, then asks whether the person is in the team, as `set_grant` in `postgres/grants.rs` does (`FOR SHARE` on the team, then `check_level_for_write`). Otherwise a removal at the same moment misses the new row, and an old grant is left for the day they join again. Moving a diagram (`places-and-folders`) has to lock both teams `FOR UPDATE` before the diagram, and `set_grant` then has to check that the diagram is still in the team it locked.
- `features/access/` holds the levels: `AccessLevel` (view, comment, edit, admin; no level is `None`), `LevelCheck::judge` (the one refusal: 404 as for an unknown id, 403 `forbidden` when too low), the port `AccessRepository` and `AccessService::require_level`. One query reads every source on both databases, `diagram_levels_sql!` in `infrastructure/db/mod.rs`.
- The route table (part 3): `ROUTE_RULES` in `features/access/route_rules.rs` has a line of method, path below `/diagrams/{diagram_id}` and `RightsRow` (`Open` A1, `Discuss` A2, `Change` A3, `Administer` A4) for each of the 18 diagram routes; deleting a version has two lines, one's own and another person's. The routers of `diagrams`, `versions`, `sharing` and `grants` are built with `DiagramRouter`, which takes one method and handler at a time.
- **To add a diagram route**: a line in `ROUTE_RULES`, `DiagramRouter::from_rules(ROUTE_RULES).route(...)` (or `route_with_body_limit`) in the feature's `routes.rs`, and a valid request in `example_request` of `tests/diagram_route_levels.rs`. The table does not enforce the level: the service still asks for it, and the test finds a difference.
- A route without a row fails: `DiagramRouter` panics while the router is built, so the server does not start and every router test fails. Shown by unit tests in `route_rules.rs`, one with the table without its first line, one with a new method on a known path; a third reads `src/` and fails when another file writes a path below a diagram itself. A line without a route, or without an example request, fails `diagram_route_levels.rs`.
- How a route asks: a read calls `require_level`, then reads by the diagram's id alone. A write hands a `LevelCheck` to the repository, and `begin_checked_write` in both adapters judges it in the write's own transaction; the refusal comes back as the error, so the outcomes have no `NotFound` any more.
- `access` is in `GET /api/diagrams/{diagram_id}` and in each entry of the list. The diagram's `ETag` has the level too, since it changes without a save. Deleting a version: one's own needs edit, another person's or one without an author needs admin. A version's author is who tagged it. On a diagram without a level the version routes now answer "No diagram has this id.", as for an unknown diagram.
- Checks: on `f27bf8d0` (part 9) every check passed but `server e2e`, and `passed` and `acceptance` after it: 1 of its 288 tests failed, since a team dialog that closes after a refusal still said the problem beside the page; part 10 fixed it in a commit of its own. For part 10 `bun run check` and the static build passed on the laptop; no Rust changed.
- Sizes (part 10), static build on the laptop: all JavaScript 857,298 of 860,000 bytes (D21; 848,394 after part 9), the first load 170,943 of 190,000, the code editor 136,273 of 150,000. The budget of the Docker image is 19,490,000 bytes (D17). The notes in `performance-budgets.json` name this plan in `docs/plans/archive/`, where it goes at the fold.
- Tests of part 10: on `6f9b7762` every check passed but `server e2e`, where 298 tests passed and 2 of the 12 in `tests/server/dashboard-places.spec.ts` failed. Both were the page writing the shown place into an address it should leave: over the next history entry after a fast Forward, and in another order of parameters. `addressToCorrect` in `place-address.ts` decides that now, with unit tests. Tests about reopening the diagram open last need `reopenLastDiagramStorageState`, since the tests' browser state turns it off. Nobody has looked at the places in a browser yet.
- **CodeQL**: no assertion message holds a user id or a path with one, or it reports cleartext logging. Name the case instead.
- Half tested: TM-05.4 for a diagram moved into the team (`places-and-folders`). Not criteria of this task, but half there: TM-04.2 (no guests) and TM-04.6 (no two admins at once).
- Checked by the adviser on 2026-12-27: part 9, from its commits; every check of parts 7 and 8 passed but the size of the Docker image, raised in part 9; none of the tests of part 9 had run yet.
- Left: nothing in this plan; the pull request is ready once every check on its head commit passed.
- A body that breaks its rule is refused before the level is asked on `PUT` of a diagram (422, also for a document whose `id` is not the path's), on tagging a version and on the visibility, also for an unknown id, so a test of refusals needs valid bodies. `AppError::Forbidden` takes its message. `diagram_levels.rs` has a server with a team and groups to copy from.
- Row A5 has no line yet: a route that also depends on the team role needs a row of its own. `GET /api/diagrams/{diagram_id}/access` (TM-04.3) is not in this task.
- On PostgreSQL a write locks the diagram's row first and then, shared, the rows that gave the level (direct grant, group grant and membership, team membership). A request that takes access away needs no lock of its own, but one that deletes several of these in one transaction does it in this order: diagrams, direct grants, group grants, group members, team members. Another order can end in a deadlock, which PostgreSQL breaks with an error.
- No foreign key ties `user_group_members`, a grant or an invitation to `team_members`, so ending a membership deletes them itself (`END_MEMBERSHIP` in `team_sql.rs`, in the order above); a new table of rights in a team joins that list. The level query trusts it: it does not ask whether a group's member is still in the team.
- For `people-and-guests`: an invitation to a diagram has no route yet, and `END_MEMBERSHIP` deletes only the team's own invitations for the person's email, not one to a diagram of the team.
- User groups and their default levels have no screen in this plan (TM-05.6, how many diagrams a group has access to, is in no answer either).
- For later tasks: `embed_tokens.session_id` refers to `sessions.token_hash`, the only key `sessions` has. The table checks of `invitations` allow every role and level; that a guest gets view or comment only, and that nobody is invited as an owner, is for the service.
- Test helpers: `tests/common/team_server.rs`, a server with a team, its owner and a member whose role the test sets, with `create_group`, `join_group`, `owner_grants` and `remove_member_during` (a removal and another request at once); in `tests/common/test_database.rs`: `old_test_database(name, last_migration)` with `upgrade()`, `TestDatabase::refuses(sql)` and `TestDatabase::execute_uncommitted(sql, values)`, a statement in a transaction that stays open, and `TestDatabase::contents()`, every row of every table as text, to show that a refusal changed nothing. A new test file that opens a database goes into `databaseTestFiles` in `scripts/ci/server-tests-on-both-databases.ts`.
- Decisions: D1 to D24.
- Files: in `crates/dbtablesketch-server/`, `src/features/access/`, `src/features/teams/`, `src/features/invitations/`, the repositories, services and handlers of `diagrams`, `versions` and `sharing`, `src/infrastructure/db/`, and in `tests/` `diagram_levels.rs`, `diagram_route_levels.rs`, `diagram_grants.rs`, `team_roles.rs`, `team_route_roles.rs`, `team_diagrams.rs`, `account_deletion_teams.rs`, `user_groups.rs`, `invitations.rs`; in `apps/web/`, `src/lib/features/teams/`, `src/lib/features/dashboard/`, `src/lib/features/diagrams/`, `src/lib/features/settings/`, `src/routes/invite/`, `src/routes/settings/teams/`, `src/routes/design-preview/invitation/`, `src/routes/design-preview/teams/`, `src/lib/server-api/teams-client.ts`.
- Open questions: none.
