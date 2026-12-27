# audit-log Who did what with access, teams, accounts and settings (#1063)

An audit log for server mode (decision D25). Each change of access, of a team, of an account or of the instance's settings writes one event in the transaction of the change. The instance admin reads the instance's events, a team's owners and admins read the team's, and both can filter and export them. It covers SV-12 in `docs/plans/acceptance/07-platform.md`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue audit-log part N from docs/plans/tasks/audit-log/README.md.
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
| Worktree | `worktrees/audit-log` | 2026-12-27 |
| Branch | `feat/audit-log` from `origin/develop` at `b4119d27`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1063] summary` | 2026-12-27 |
| Pull request | #1162 (draft; part 5 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1063 (SV-12); part sub-issues #1157 to #1161 (label `part`) | 2026-12-27 |
| Criteria | SV-12.3 to SV-12.8. SV-12.1 waits for `user-management` and SV-12.2 for `single-sign-on` (`docs/plans/03-feature-scope.md`, Building order of Phase 3); everything of them that exists today is built and tested here (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/audit-log`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1063] merge develop into feat/audit-log"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/audit-log/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- An event is written in the transaction of its change, never before or after it. A change that is refused, or changes nothing because it was so already, writes none.
- An event holds ids, never a person's name or email, never a diagram's name or anything else from inside it, never a password, token, link, share id or secret (D3, D4). Names are looked up when the log is read.
- No answer tells a person about a diagram, team or person they could not see before, and the instance admin learns nothing about a team but its id.
- No request but the export writes an event by reading, and no request changes or deletes one.
- SQL exists for SQLite and PostgreSQL; CI runs the repository tests on both, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.
- Text a person sees goes in `apps/web/src/lib/i18n/`. The pages come in the design preview first and in the app from the same components.
- `live-server` (#1154) runs beside this task and changes `features/diagrams/service.rs`, `state.rs`, `routes.rs` and both `migrations/` folders, where it takes 0014: this task takes 0015. Touch those files, `config.rs` and `tests/guards.rs` as little as possible, and nothing in `crates/dbtablesketch-core/`. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-events-of-a-team.md` | opus | #1157 | The table, the event as a type, and every write of rows B5 and B6 with its event (SV-12.1 for teams, SV-12.4) |
| 2 | `part-02-diagrams-and-settings.md` | opus | #1158 | Row A4 on a team's diagram, and row C2 with a route table of its own (SV-12.1, SV-12.3) |
| 3 | `part-03-accounts-and-sign-in.md` | opus | #1159 | Sign-in, passwords, emails and the operator's command (SV-12.2 but for the provider) |
| 4 | `part-04-reading-and-export.md` | opus | #1160 | Both lists with filters, 365 days, and the export (SV-12.5, SV-12.6, SV-12.8) |
| 5 | `part-05-the-pages.md` | opus | #1161 | `/settings/audit` and `/settings/teams/<team id>/audit`, in the preview and the app, and the pull request ready (SV-12.7) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 The event, and those of a team (2026-12-27; its tests run in CI only, see Handoff)
- [x] Part 2 Events of diagrams and of the instance (2026-12-27; its tests run in CI only, see Handoff)
- [x] Part 3 Events of accounts (2026-12-27; its tests run in CI only, see Handoff)
- [ ] Part 4 Reading, keeping and exporting
- [ ] Part 5 The pages

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/audit-log`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): five parts, not the four of the building order. Reason: the writes of teams, of diagrams and settings, and of accounts touch different files, and each is a session's work.
- D3 (2026-12-27, adviser): `audit_events` has no foreign key to users, and `team_id` is one with `ON DELETE CASCADE`. The ids of the person and of what the event is about stay after an account is deleted; reading then finds no name and says Deleted account. Reason: SV-12.6, and no statement has to clean the log.
- D4 (2026-12-27, adviser): an invitation's event holds the invitation's id and its role or level, not the email; while the invitation is pending the reader looks the email up. A changed email, SMTP username, sender address or sender name says only that it changed. Reason: an account made later with that email could otherwise be found in the log after it was deleted (SV-12.6).
- D5 (2026-12-27, adviser): a team's or group's name may stand in a team's event (renamed, deleted group), never in an instance event. Deleting a team is an instance event with the team's id alone. Reason: a team's events go with the team, and SV-12.5.
- D6 (2026-12-27, adviser): joining a team or a diagram by an invitation, leaving either, and a membership that ends because the account was deleted write team events too, though they are in no row of SV-12.1. Reason: a log of access that misses who came and went answers no question about access.
- D7 (2026-12-27, adviser): making an account (setup, sign-up, by invitation) and deleting one's own write instance events. The session that starts with a new account is part of that event, not a sign-in of its own.
- D8 (2026-12-27, adviser): a failed sign-in writes its event after the answer, in a task of its own. Reason: a slower answer for an existing email would tell that it exists (SV-04.3); nothing was changed, so there is no transaction to share.
- D9 (2026-12-27, adviser): a team's event stores no client address at all, rather than leaving it out when read.
- D10 (2026-12-27, part 2): the test mail and the update check write no event, since they change nothing that is stored (SV-12.1 is about requests that change something). Their lines in `INSTANCE_ROUTE_RULES` say so.
- D11 (2026-12-27, part 2): a setting is the subject by its key, an email setting as `email.<field>`, all of the one kind `setting_changed`. Whether a value changed is judged on the settings in use, with the password decrypted: the same password entered again is no change, and a port that follows the security is one. Reason: the encrypted text differs at every save.
- D12 (2026-12-27, part 2): whoever accepts an invitation to a team's diagram writes `diagram_guest_joined` from outside the team, `diagram_access_given` from inside it, and `diagram_access_changed` when a lower grant is raised.
- D13 (2026-12-27, adviser, asked by part 2): a guest who deletes their account writes `diagram_guest_left` in the log of the team for each diagram of a team they had a grant on without being a member, in the transaction of the deletion. Reason: D6 covers whoever comes and goes. A grant beside a membership ends with `member_left` alone, and one on a personal diagram writes none.
- D14 (2026-12-27, part 3): a failed sign-in names no person as the one who did it (`actor_user_id` is NULL, as for the operator); its subject is the account. Whoever uses a reset link counts as the person, since they read the account's mail. A wrong current password on the account page is no sign-in and writes no event. An address that changes only in case is the same address and writes none.
- D15 (2026-12-27, part 3): at most 100 events of failed sign-ins wait, one is stored at a time, and one beyond them is lost with a warning in the server's log. A stopping server gives those that wait a second. Reason: a flood of guesses from many addresses must take neither memory nor connections.

## Handoff

- Done: part 3. Making, using, changing and deleting an account write their events: `account_created`, `account_deleted`, `signed_in`, `sign_in_failed`, `signed_out_everywhere`, `password_changed`, `password_reset` and `email_changed`, all of the instance with the person as the subject. A new password and the end of the sessions are one transaction now (`UserRepository::set_password_hash` with a `PasswordSetter`).
- Not run yet: every new or changed test of this part (`audit_events_of_accounts.rs`, the accounts in `audit_secrets.rs`, `sv_12_2_the_command_writes_an_event_without_a_person_or_an_address` in `reset_password.rs`, and the tests whose calls got new arguments). Locally `cargo fmt --check`, `clippy --all-targets` on the server crate, and Prettier and ESLint on the changed files pass; `bun run typecheck` was not run, since the WebAssembly modules are not built here. CI on this part's commit is still open.
- CI on part 2's commit (`e6e17b23`), read just before the push of this part: the Rust jobs on Linux, Windows and macOS and the server tests on PostgreSQL passed, so the tests of parts 1 and 2 have run on both databases. Nothing had failed; `server e2e` and `e2e (app 6/6)` were still running, and the push can have cancelled them.
- Checked by the adviser on part 3's files, commits and CI (2026-12-27): the tests of parts 1 and 2 passed on both databases, part 3's have not run yet. Its diff is being read while part 4 runs; what is found comes to that tab.
- Left: parts 4 and 5. Part 4 first reads the check runs of the head commit and fixes what failed.
- For the tests of parts 4 and 5:
  - `SharingServer::start` empties the log at its end, so a test starts without the events of its two accounts. `SharingServer::state()` is a state over it. Its requests share `failed_sign_in_events`; a state with one of its own loses the event when the request ends.
  - `tests/common/account_requests.rs` holds the requests of accounts as `diagram_requests.rs` and `instance_requests.rs` hold those of their tables; `tests/common/audit_log.rs` reads, empties and hides the log. In it `operator` stands for every event without a person.
  - The test of SV-12.3 is `tests/audit_secrets.rs`, its forbidden texts are in `tests/common/audited_requests.rs`. SQLite's text of a row doubles every `'`, so a forbidden text must hold none.
- For part 4: routes below `/instance` are lines of `INSTANCE_ROUTE_RULES`, added through `InstanceRouter`; a route without a line stops the server. `AuditSource::by_user(...).from_address(client_address)` is the source of an instance event.
- For part 4: the keys in `details` are `name`, `role`, `level`, `visibility` and `value` (each with `old` and `new`), `group` (`id`, `name`), `user_id`, `invitation_id`, `version_id`, and `way` (`password`, `setup`, `sign_up`, `invitation`, `mail` or `command`; `AccountWay`). An event without a person is the operator's when its way is `command`, and a stranger's when its kind is `sign_in_failed`. A setting with empty details changed without saying to what. An invitation to a diagram has the diagram as its subject and its own id in `invitation_id`.
- For part 5: `diagram_guest_joined` and `setting_changed` are new kinds, `setting` a new subject type. The kinds of accounts are listed under Done.
- PostgreSQL: a write of row A4 now locks the diagram's team (shared) before the diagram (`begin_administering_write`), since the event refers to the team and whoever deletes a team or removes a member holds it first. A save of settings locks `instance_settings` against another save, so the old value in the event is the one it replaces.
- Not logged by themselves: the unused invitations that go with a guest's removed grant, and an earlier invitation for the same email that a new one replaces.
- Work after an answer: `features/after_answer.rs` (`AfterAnswerTasks`), taken out of the password reset's requests, which use it now.
- PostgreSQL: deleting an account locks the teams of its guest grants too, with its own teams and in the order of the ids, and starts again when the person came onto another team's diagram meanwhile.
- Decisions: D13 to D15 are new.
- Files: `src/features/audit/`, `src/features/auth/`, `src/features/accounts/`, `src/features/password_reset/`, `src/features/after_answer.rs`, `src/state.rs`, `src/main.rs` and both adapters, all in `crates/dbtablesketch-server/`; `scripts/ci/server-tests-on-both-databases.ts`.
- Open questions: none.
