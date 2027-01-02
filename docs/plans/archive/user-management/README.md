# user-management The instance admin manages accounts (#1061)

The page `/settings/users` in server mode, with its requests: the instance admin lists the accounts, invites people to the instance, suspends them, makes other admins and deletes accounts. It gives the admin no access to anybody's diagrams or teams. It covers SV-10 in `docs/plans/acceptance/07-platform.md`, and finishes TM-01.6 and SV-12.1, which waited for it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue user-management part N from docs/plans/archive/user-management/README.md.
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
| Worktree | `worktrees/user-management` | 2026-12-27 |
| Branch | `feat/user-management` from `origin/develop` at `8c055ad6`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1061] summary` | 2026-12-27 |
| Pull request | #1167 (draft; part 4 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1061 (SV-10); part sub-issues #1163 to #1166 (label `part`) | 2026-12-27 |
| Criteria | SV-10.1 to SV-10.6, TM-01.6 (its suspended account) and SV-12.1 (the writes of row C2) (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/user-management`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1061] merge develop into feat/user-management"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/user-management/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Every rule about who is an admin and how many there are is judged inside the transaction of the write, for the person who asks too: a role read at the start of the request may be gone by then.
- No answer of this feature names a diagram, a share id or a team, but for the one dialog of SV-10.5, which names the teams that need a new owner and their members' names, never their emails.
- Each write is a line of `INSTANCE_ROUTE_RULES` with its audit kinds and stores its event in its transaction (SV-12.1, SV-12.4), with ids and roles only (D3 to D5 of `docs/plans/archive/audit-log/README.md`).
- SQL exists for SQLite and PostgreSQL; CI runs the repository tests on both, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.
- Text a person sees goes in `apps/web/src/lib/i18n/`. The page comes in the design preview first and in the app from the same components.
- `live-server` or `live-code` runs beside this task and changes `features/live/`, `features/diagrams/service.rs`, `state.rs`, `routes.rs` and `crates/dbtablesketch-core/`: touch the shared ones as little as possible and the core not at all. No migration is expected here (`users.suspended_at`, `users.last_sign_in_at` and an invitation without a team or diagram are in 0012); one that is needed after all takes the next free number on `develop`. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-accounts-and-suspending.md` | opus | #1163 | The list, suspend and unsuspend, and the admin role on the server (SV-10.1, SV-10.3, SV-10.4, TM-01.6) |
| 2 | `part-02-inviting-and-deleting.md` | opus | #1164 | Invitations to the instance, and deleting somebody's account with new owners for their teams (SV-10.2, SV-10.5) |
| 3 | `part-03-the-users-page.md` | opus | #1165 | `/settings/users` with the list, suspending and admins, in the preview and the app (SV-10.1, SV-10.3, SV-10.4, SV-10.6) |
| 4 | `part-04-invite-and-delete-dialogs.md` | opus | #1166 | Invite a person, Delete account with new owners, and the pull request ready (SV-10.2, SV-10.5) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Accounts, suspending and admins
- [x] Part 2 Inviting and deleting
- [x] Part 3 The Users page
- [x] Part 4 Inviting and deleting on the page

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/user-management`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): an invitation to the instance is for somebody without an account. Creating the account uses it up in the same transaction. For somebody signed in the page says that they have an account, and accepting answers TM-01.6's 404 and leaves the invitation. Reason: it gives nothing but an account.
- D3 (2026-12-27, adviser): an admin cannot suspend or demote themself while they are the last admin who is not suspended (409 `last_admin`); with another one they can, and the page asks first. Reason: SV-10.4 names no other limit.
- D4 (2026-12-27, adviser): a suspended account keeps its invitations in the table, and they answer 404 until it is unsuspended. Reason: `Invitation::is_open` does so already, and suspending changes nothing else.
- D5 (2026-12-27, part 1): the list is searched, sorted and cut in Rust (`features/users/user_page.rs`), not by SQL: by the name in lower case, character by character, then by the id. The cursor is the id, `_` and that name, so an account that is gone or renamed still leaves its place. Reason: SQLite's `lower` knows only ASCII and PostgreSQL sorts by its collation; all 10,000 accounts are read in 50 ms.
- D6 (2026-12-27, part 1): signing in to a suspended account with the right password writes `sign_in_failed` with `failure: account_suspended`, by nobody known, after the answer, as a wrong password does (D8 of the audit log). Reason: SV-12.2 wants every failed sign-in to an existing account, and an admin should see that somebody has the password. The limiter counts it as a right password.
- D7 (2026-12-27, part 1): whoever asks is judged again in the transaction, before what they ask: 401 when their account is gone or suspended by then, 403 when they are no admin any more, then 404, then 409 `last_admin`. So of two admins who demote each other at once the second gets 403, who suspend each other 401, and who each give up their own role 409. A change to what is there already answers 204 and writes nothing.
- D8 (2026-12-27, part 1): `DELETE /api/account` judges the last admin in its transaction, so after the confirmation and the password, no longer before them.
- D9 (2026-12-27, part 2): `POST /api/invitations/sign-up` looks at the invitation before it answers `sign_up_closed`: one to the instance goes on, and every other body, token or invitation still reads only that sign-up is closed. Reason: SV-10.2 wants the account whatever the settings say, and TM-01.5's answers stay.
- D10 (2026-12-27, part 2): an invitation to the instance answers `role: "member"`, and its events are the kinds `account_invitation_created` and `account_invitation_revoked` in the instance's log, which names the email while it is pending. Reason: the fields are those of TM-01.2, and a team's log does the same.
- D11 (2026-12-27, part 2): one's own account answers 409 `last_admin` for the last admin and 409 `own_account` with a second one; asking what its deletion would do answers `own_account` too. Reason: SV-10.4 names the first, and the page can tell the two apart.
- D12 (2026-12-27, part 2): a named owner answers 422 `not_in_team` when they are not another member of the team now, when everybody else has left it (the team would go, which the admin was not told), and when the person is not in that team. Named for a team that has another owner by now, they stay what they are. The 422 goes before the 409 `last_owner`.
- D13 (2026-12-27, part 2): deleting an account as the admin also deletes the pending invitation to the instance for its email, without an event. Reason: a link the person kept would let them back in, as TM-01.7 says of a team. Those to teams and diagrams stay, as when somebody deletes their own account.
- D14 (2026-12-27, part 3): `GET /api/instance/users` also answers `last_admin_id`, the only admin who is not suspended, null while there is another, whatever the search and the page leave of the list. `/settings/users` disables Suspend and Remove as admin with it, and `/settings/account` shows AC-02.5's sentence only to that admin. Reason: neither page can know it from 50 accounts, and one request serves both.
- D15 (2026-12-27, part 3): `totalGzipBytes` goes from 960,000 to 970,000 for the Users page and its preview. Reason: 966,228 bytes measured on the laptop, 9,586 more than the 956,642 of the audit log.
- D16 (2026-12-27, part 3): the row the keyboard was at last stays in the DOM with the one before and after it, wherever the page is scrolled to, so that Tab goes on from there and a closing dialog finds its button. With at most 50 rows for the view it stays under 60.
- D17 (2026-12-27, part 3): the search is not in the page's address, unlike the filters of the audit log. Reason: it is somebody's name or email, which browsers and proxies keep.
- D18 (2026-12-27, part 3): a refusal is said in the open dialog, not on the page, which may be scrolled far from its top. After `last_admin` and `not_found` the list is read again as far as it was loaded, and the dialog has only Close.
- D19 (2026-12-27, part 4): `totalGzipBytes` goes from 970,000 to 980,000 for the two dialogs, the pending invitations, `/invite` for the instance and their preview. Reason: 971,788 bytes measured on the laptop, 5,560 more than the 966,228 of part 3.
- D20 (2026-12-27, part 4): on `/invite` for the instance Create account leads straight to the dashboard and the tab forgets the link. Somebody signed in with the invited email has only Open the app; with another email they read that they have an account, and Sign out keeps the invitation. Reason: D2, and one's browser may be shared with the invited person.
- D21 (2026-12-27, part 4): the dialog of Delete account counts the teams that go and names only those that need a new owner. A member without a name is "Member without a name", and the admin has "(you)" behind theirs. Reason: SV-10.5 names nothing else, and an email is never told.
- D22 (2026-12-27, part 4): the pending invitations are read again after each change of an account and after a deletion. Reason: an invitation works only while its maker is an admin (D4), and deleting an account takes the one for its email along (D13).

## Handoff

- Done: part 4. On `/settings/users` Invite a person with the link once, the pending invitations with Revoke, and Delete account in the menu of everybody else; `/invite` for the instance; the preview's states `invite`, `invitation-link`, `delete`, `delete-owners`, `delete-refused` and `delete-gone` of the users and `instance-signed-out`, `instance-signed-in` and `instance-other-account` of the invitation. The changelog line of the Users page says it too.
- Nothing changed on the server. `invitations_create_accounts` was on `/settings/instance` already, and the audit log has its sentences from part 2.
- Checked locally: `bun run check`, the bundle size, and the preview in both themes and at a width of 360, driven by keyboard in headless Chrome. The page was not tried against a real server; `users-invite.spec.ts` and `users-delete.spec.ts` do that in CI.
- The tests of part 4, first run by CI on its commit: `email-typed-out.test.ts`, `instance-invitations-state.svelte.test.ts`, `user-deletion-state.svelte.test.ts`, more in `users-client.test.ts`, `teams-client.test.ts` and `invitation-state.svelte.test.ts`, `tests/e2e/users-dialogs-preview.spec.ts`, more states in `users-preview.spec.ts` and `invitation-preview.spec.ts`, `tests/server/users-invite.spec.ts` and `tests/server/users-delete.spec.ts`.
- Part 3's run (`516c5d9b`): every Rust test of parts 2 and 3 passed, on PostgreSQL too. Two tests failed on one thing, axe's landmark rule on an open account menu, which is checked now as the dashboard's menus are; the test of the 500 accounts was flaky when End came before the last rows were laid out, and presses it again now. Both are fixed in a commit of their own.
- `develop` with `live-server` (#1154) is merged in; the only conflicts were imports in `sqlite.rs` and `postgres.rs`. For the live tasks: suspending or deleting an account deletes its sessions, so its live connections close when they next check their session. That they close at once is RT-04.4 and is not done here; `set_suspended` and `delete_user` of `features/users/service.rs` are the places for it.
- The first run of part 4 (`5bc57ada`): everything passed but one preview test of SV-10.4, which opened a second menu while the first one faded out (about 60 ms, measured); the shared step in `users-pages.ts` waits for that now. VH-04.1 was flaky once.
- Criteria with tests now: SV-10.1 to SV-10.6, TM-01.6 (its suspended account) and SV-12.1 (the writes of row C2).
- Left: the adviser's merge and fold.
- Decisions: D19 to D22 are new.
- Files: `apps/web/src/lib/features/users/`, `features/accounts/email-typed-out.ts`, `features/teams/invitation-page.svelte` and its state, `server-api/users-client.ts` and `teams-client.ts`, `features/design-preview/`, `performance-budgets.json`.
- Open questions: none.
