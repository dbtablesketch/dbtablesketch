# profile-photo A photo for the avatar (#1448)

Task A13 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, on a server alone. After it a person has their photo where their initials stand today.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue profile-photo part N from docs/plans/tasks/profile-photo/README.md.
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
| Worktree | `worktrees/profile-photo` | 2026-12-31 |
| Branch | `feat/profile-photo` from `docs/profile-photo-plan` (local, on top of #1444) at `a3323983` | 2026-12-31 |
| Commits | `<type>:[#1448] summary` | 2026-12-31 |
| Pull request | #1487, a draft until part 5 marks it ready | 2026-12-31 |
| CI | every part | 2026-12-31 |
| Issues | #1448 (AC-07); part sub-issues #1449 to #1452 and #1486 (label `part`) | 2026-12-31 |
| Criteria | AC-07.1 to AC-07.8 (tests name them; the adviser ticks them at the fold) | 2026-12-31 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/profile-photo`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1448] merge develop into feat/profile-photo"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/profile-photo/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The original file never leaves the browser: not in a request, not in browser storage, not in a log.
- The server never decodes a picture and gets no library for it.
- It runs beside the tasks of lane B, which change the editor: keep the changes in `diagram-editor.svelte` to none if that is possible.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- Local only is over (adviser, 2026-12-31): there are runners again. Push, and read CI.
- Run no test, lint, type check or build on the laptop (owner, 2026-12-31; this goes before every other rule here, in the part files and in AGENTS.md): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy` or `cargo fmt --check`, no tests. CI does them all. Only `prettier --write` on the few files that changed.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1449 | The avatar with a photo, and the section of the account page (the look of AC-07.1, AC-07.2, AC-07.6) |
| 2 | `part-02-kept-on-the-server.md` | opus | #1450 | The routes, the store and the limits (AC-07.4, AC-07.5, AC-07.7) |
| 3 | `part-03-wherever-the-name-is.md` | opus | #1451 | `avatar_id` beside each name, live too, and nowhere in public (the server's half of AC-07.6 and AC-07.8) |
| 4 | `part-04-in-the-app-and-ready.md` | opus | #1452 | The photo set in the settings and shown everywhere, and the pull request ready (AC-07.1 to AC-07.3, AC-07.6, AC-07.8) |
| 5 | `part-05-beside-a-proposal-and-ready.md` | opus | #1486 | The photo beside a proposal's people (AC-07.6 whole), every test of the task run, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-31.
- [x] Part 1 In the design preview (2026-12-31, committed locally; its tests have not run)
- [x] Part 2 Kept on the server (2026-12-31, committed locally; its tests have not run)
- [x] Part 3 Wherever the name is (2026-12-31, committed locally; its tests have not run)
- [x] Part 4 In the app, and ready (2026-12-31, committed locally; no test of the four parts has run, and the pull request is the adviser's)
- [ ] Part 5 Beside a proposal, and ready

## Decisions

- D1 (2026-12-31, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/profile-photo`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-31, adviser): one component draws a person's avatar everywhere, with the photo over the initials. Reason: AC-07.6 names seven places, and a photo that fails has to leave the initials in each.
- D3 (2026-12-31, adviser): every answer and message that tells a person's name to somebody signed in gets `avatar_id` beside it, null without a photo. Reason: D40; a list of its own would be another request for each page.
- D4 (2026-12-31, part 1): the places of AC-07.6 that had a name and no initials (messages, a team's members, Manage access, the Users page) get an avatar before the name, initials for who has no photo. The name moves right by the avatar's width and no row gets higher on a wide screen. Groups, invitations and the list of discussions get none. Reason: AC-07.6 names these places, and only the account menu and the people in a diagram had initials.
- D5 (2026-12-31, part 1): the preview's people keep their names (Ada, Bea and others), since many tests read them; the new account page preview has Shibbir.
- D6 (2026-12-31, part 2): an admin removes a photo with `DELETE /api/instance/users/{user_id}/avatar`, not `/api/users/...` as part 2 says. Reason: every other request about somebody's account is below `/instance/users`, whose table of rules checks the role and the audit event.
- D7 (2026-12-31, part 2): setting and removing one's own photo share a limit of 30 an hour for each account, in memory (429 `too_many_avatar_changes`); a refused file does not count. Reason: AC-07.4 asks for a limit and names no number, and the app's other limits are for one purpose each.
- D8 (2026-12-31, part 2): the JPEG has to end with its end marker, so one that is cut short or has something behind the picture is refused.
- D9 (2026-12-31, part 3): `avatar_id` stands beside a name where the app shows an avatar (AC-07.6), and not where the name is only part of a sentence or a plain list: `user_name` of a live batch, discussion or proposal event, a version's author, the audit log, a token's owner, an invitation, and the new owners of a team. This narrows D3. Reason: nothing would show it there, and the messages and threads inside a discussion event carry it already.
- D10 (2026-12-31, part 3): a photo that is set or removed tells `AccessChange::OfPerson`, as a new role does, so the connections ask again for what the others are told. Reason: that way exists, reaches every diagram the person has open, and costs one question for each connection.
- D11 (2026-12-31, part 4): an admin's own row on the Users page has no Remove photo: one's own is removed on the account page, as one's own account is deleted there. Reason: two ways to the same thing, of which one would write an audit event about oneself.
- D12 (2026-12-31, part 4): no row in the landing page's comparison. Reason: a photo is a small detail beside "Avatars of everybody who is here", and "Account" compares whether one is needed.
- D13 (2026-12-31, part 4): in the design preview the id of a photo is its address, and the account page takes `addressOfPhoto`, so the preview shows the app's own page with its own requests. Reason: the section stood above the page there, apart from what it does in the app.
- D14 (2026-12-31, part 5): in a proposal the avatar stands beside who applied or declined it, in the head of the proposal and of its review; who sent it has none, neither photo nor initials. Reason: part 5 says none for a program's proposal, and every proposal is a program's (`sent_through` is `api` or `mcp`, with a person's token). The rows of the list name only the sender, so they have no avatar. The row does name the person ("Raihan, through the API"), so the adviser may want it otherwise: the client reads the sender's photo already, and `proposal-sender.svelte` is the one place to change.

## Handoff

- Part 5 is under way: the code and its tests are pushed at `be06c80c`, and CI run 52924472761 of it is being read. So far: the Rust tests on SQLite passed but for four that counted the fields of the signed-in user, which has `avatar_id` too now (`sessions.rs`, `setup.rs`, mended), and four checks of the initials in the account menu read its hidden name too (mended). That and the list of `server-tests-on-both-databases.ts` are committed and wait for the end of that run before they are pushed.
- Not checked on the laptop, so CI is the first to look: the type check of `7b460346` (the initials in the account menu), lint and type check of the change in `team-settings.spec.ts` (the comparison with the preview, whose people have photos, now hides them), and `cargo check` and `clippy` of `6193b37e` (`sessions.rs`, `setup.rs`). The changed tests of the three waiting commits have not run.

- Done: all four parts, committed locally on `feat/profile-photo`, not pushed. Part 4: the section Photo above Profile on `/settings/account` with the real requests (`server-api/profile-photo-client.ts`); a saved or removed photo goes into the settings' session, so the account menu shows it at once, and on the dashboard the menu reads it with the user; Remove photo with a question in the menu of a person who has one on the Users page, in the design preview too (`/design-preview/users/remove-photo`); the changelog line. The other places of AC-07.6 had their avatars from part 1 and the addresses from part 3.
- To look at: `/design-preview/profile-photo/` with `none`, `photo`, `refused`, `not-loaded` (now the whole account page); `/design-preview/users/few` and `remove-photo`; `/d/online-shop?show=people` and `?show=sharing-team`; `/design-preview/teams/owner`; `/d/online-shop?show=discussions` in a server build.
- Checks of part 4: `prettier` and `eslint` pass; the typecheck has the same 5 errors as before, all missing WASM modules that are not built here. No Rust changed in part 4, so no `cargo` ran.
- **No test of any part has run**, here or in CI, so no criterion counts as tested yet. Which tests name them:
  - AC-07.1: `tests/server/profile-photo.spec.ts`, `tests/e2e/profile-photo-preview.spec.ts`; that the static build has none of it, `scripts/design-preview-flag.test.ts`
  - AC-07.2: the same two spec files, `small-photo.test.ts`
  - AC-07.3: `tests/server/profile-photo.spec.ts` (reads the raw bytes the browser sent, through `network-between.ts`, and every file of the data folder), `tests/e2e/profile-photo-preview.spec.ts`
  - AC-07.4, AC-07.5: Rust `tests/avatars.rs`, the unit tests in `features/avatars/`; `profile-photo-client.test.ts`
  - AC-07.6: `tests/server/profile-photo-everywhere.spec.ts`, Rust `tests/avatars_beside_names.rs`, the client and presence tests, the preview spec, `tests/server/discussions-preview.spec.ts`. Proposals have only the Rust half, see below
  - AC-07.7: Rust `tests/avatars.rs`; `tests/server/profile-photo.spec.ts`, `tests/e2e/users-preview.spec.ts`, `users-state.svelte.test.ts`, `users-client.test.ts`
  - AC-07.8: Rust `tests/avatars_not_in_public.rs`; axe in the two server specs and the preview spec
- Also not run: the Rust tests whose expected answers got `avatar_id` (`diagram_access_list`, `discussion_mentions`, `discussion_reading`, `discussion_status`, `discussion_threads`, `live_access`, `live_presence`, `proposal_applying`, `proposal_moment`, `proposals_api`, `proposals_of_accounts`, `team_roles`, `user_list`), the live messages' shared examples, and `guards`, `audit_events_of_settings`, `embed_tokens`, `v1_rights`, `describe-audit-event.test.ts`; and every existing suite, parity too. Look first at the turned picture (`imageOrientation` together with `resizeWidth`), the presence, users, team and Manage access tests, `presence-lost-network.spec.ts` (its network now keeps what was sent), and the account page's tests, which have a section more above Profile.
- Not measured: `firstLoadGzipBytes` and the other bundle sizes (no build ran; no budget was changed), and the size of the Docker image. The account menu now takes `person-photo.ts` with it, a few lines; the section and its requests are in the server's account page alone, and in the design preview.
- Left: part 5, with `feat/proposals-panel` merged in at `6f158683` (adviser, 2026-12-31). RT-02.6 in `05-sharing-teams.md` was reworded in part 3 and its tick left.
- Proposals, after the merge of `feat/proposals-panel`: AC-07.6 names them, so it is not whole before this. `ProposalParticipant` in `features/proposals/proposal.ts` needs `photoAddress`, `server-api/proposals-client.ts` has to read `avatar_id` of `sent_by` and `closed_by` with `photoOf`, and `proposal-sender.svelte` and `proposal-head.svelte` show the names. A program's proposal has the photo of the person whose token sent it in `sent_by`: show none for that sender. Then a proposal goes into `profile-photo-everywhere.spec.ts`.
- Known: an open discussion keeps the photo of its last answer until it is read again, while the avatars in the top bar change within 5 seconds. On a second server on the same database a new photo shows once the person joins again.
- Decisions: D1 to D13.
- Files: of part 4 `apps/web/src/lib/server-api/profile-photo-client.ts`, `server-api-request.ts` (a body may be a file), `features/accounts/account-page.svelte`, `account-menu.svelte`, `features/users/`, `i18n/users-messages.ts`, `features/design-preview/preview-sign-in.ts`, `preview-profile-photo.svelte`, `preview-users.ts`, `tests/server/profile-photo*.ts`, `scripts/design-preview-flag.ts`.
- Open questions: none.
