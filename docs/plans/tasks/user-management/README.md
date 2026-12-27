# user-management The instance admin manages accounts (#1061)

The page `/settings/users` in server mode, with its requests: the instance admin lists the accounts, invites people to the instance, suspends them, makes other admins and deletes accounts. It gives the admin no access to anybody's diagrams or teams. It covers SV-10 in `docs/plans/acceptance/07-platform.md`, and finishes TM-01.6 and SV-12.1, which waited for it.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue user-management part N from docs/plans/tasks/user-management/README.md.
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
- [ ] Part 3 The Users page
- [ ] Part 4 Inviting and deleting on the page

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

## Handoff

- Done: part 2, on the server.
  - `POST /api/instance/invitations` with `email` (201 with `id`, `email`, `role`, `expires_at` and `link`), `GET` (the pending ones: `id`, `email`, `role`, `inviter_name`, `expires_at`) and `DELETE /api/instance/invitations/{invitation_id}` (204).
  - `POST /api/invitations/read` answers `kind: "instance"` with `inviter_name`, `email` and `can_create_account`, which is always true for it. `POST /api/invitations/sign-up` makes the account and uses the invitation up; accepting one answers 404 and leaves it.
  - `GET /api/instance/users/{user_id}/deletion`: `personal_diagram_count`, `deleted_team_count` and `ownerless_teams` (`id`, `name`, `members` with `id` and `name`).
  - `DELETE /api/instance/users/{user_id}` with `confirmation` and `new_owners` (team id to user id): 204, 422 `confirmation_mismatch` or `not_in_team`, 409 `last_admin`, `own_account` or `last_owner` with `teams`.
- Fixed from part 1's checks (`3beade6d`), in a commit of its own: CodeQL had four alerts for assertion messages with a `user_id` in `instance_admins.rs` and `user_list.rs`. No message of a test may print an id from a variable named so.
- Part 1's checks when part 2 pushed: all green but CodeQL, with the Rust tests on SQLite (three systems) and PostgreSQL 15, `js` and the e2e shards; `acceptance` had not started.
- Checked locally: `bun run check`, `cargo clippy --all-targets`, `cargo fmt --check`. Each request was tried by hand on a debug build with SQLite, with two sign-ups by one link at once and a member who left the team between the two requests. Not tried on PostgreSQL.
- Not run yet, CI on part 2's commit is still open: the new `instance_invitations.rs` and `account_deletion_by_admin.rs`, the changed `audit_events_of_settings.rs`, `audit_secrets.rs` (its requests come from the changed `common/instance_requests.rs`) and `account_deletion.rs`, the unit tests of `invitation.rs`, `admin_count.rs` and `teams/account_deletion.rs`, and `describe-audit-event.test.ts`. Part 3 reads those check runs first.
- Checked by the adviser on Part 2 is checked from its commits and Handoff; its tests had not run when part 3 began.
- Left: parts 3 and 4.
- For part 3: `/settings/account` still hides Delete account from every admin (AC-02.5's old rule) and shows its own text; the server refuses only the last admin now. The changelog has no line yet, since nobody sees any of this before the page.
- For part 4: the audit log's sentences for the new kinds are there, in the app and the preview (step 5 of its Code section), as a test compares the kinds. `/invite` does not know `kind: "instance"` yet. The message of `last_owner` with `teams` no longer says "You", since an admin reads it too.
- Decisions: D1 to D13.
- Files: `features/invitations/`, `features/users/`, `features/teams/account_deletion.rs`, `features/auth/sign_up_service.rs`, both adapters' `invitations.rs`, `account_deletion.rs` and `users.rs`, `insert_member` in `sqlite.rs` and `postgres.rs`.
- Open questions: none.
