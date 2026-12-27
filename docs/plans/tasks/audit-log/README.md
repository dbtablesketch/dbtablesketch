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
- [ ] Part 2 Events of diagrams and of the instance
- [ ] Part 3 Events of accounts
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

## Handoff

- Done: part 1. `audit_events` (0015, both databases), `features/audit/` (`kind.rs`, `event.rs`), `audit_sql.rs`, and `insert_audit_event` in `sqlite/audit_events.rs` and `postgres/audit_events.rs`. Every write of rows B5 and B6, joining, leaving and account deletion write their event in their transaction.
- Not run yet: every Rust test, the new `tests/audit_events_of_teams.rs` (seven tests) among them; CI on part 1's commit was still open at the end, and so was CI on the commit it started from (`178a024d`, no failure so far). Locally `cargo fmt --check` and `clippy --all-targets` on the server crate pass. `bun run check` passes format and lint, and its type check stops in `apps/web` at four imports of `wasm-modules/`, which are not built in this worktree.
- Checked by the adviser on part 1's files and commit (2026-12-27); its tests have not run anywhere yet. Its diff is being read while part 2 runs; what is found comes to that tab.
- Left: parts 2 to 5. Part 2 first reads the check runs of the head commit and fixes what failed.
- For part 2:
  - `ROUTE_RULES` already names the kinds of row A4 (`DiagramAccessGiven` and so on) and of `DELETE /access/me` (`DiagramGuestLeft`), but nothing writes them yet. A guest who joins has no kind yet, since `POST /invitations/accept` is in no table.
  - A port's write takes an `AuditSource` as its last argument, from `AuditSource::by_user(&user.id, now)`; `.from_address(client_address)` adds the address, which `AuditEventRow` stores for an instance event only. Deleting a team and an account already pass it.
  - `AuditDetails` has private fields and a constructor for each allowed content: `none`, `team_renamed`, `role`, `group`, `group_of_member`. A level of a diagram, a visibility and a setting need their own, and `AuditSubject` has no setting yet.
  - The requests of the team's table and their server are in `tests/common/team_requests.rs` now; `team_route_roles.rs` uses them from there.
- For part 3: `actor_user_id` is an `Option`, `None` for the operator. `UserRepository::delete_account` already takes an `AuditSource`.
- For part 4: `at` has six digits after the second in every row (`sortable_time`), so compare it with texts made by the same function, not by `stored_time`. The index `(team_id, at, id)` serves both lists, the instance's with `team_id IS NULL`.
- Differs from the Code section: the source holds no event id, since deleting an account writes several events; each row makes its own from the source's time.
- Also: a new invitation that replaces an earlier one for the same email writes one `invitation_created` and nothing about the replaced one; making a team writes nothing. The changelog has no line yet, since nobody can see the log before part 5.
- Decisions: D1 to D9, none new.
- Files: `migrations/*/0015_audit_events.sql`, `src/features/audit/`, `src/infrastructure/db/audit_sql.rs`, both adapters' `audit_events.rs`, `tests/audit_events_of_teams.rs`, `tests/common/team_requests.rs`, all in `crates/dbtablesketch-server/`.
- Open questions: none.
