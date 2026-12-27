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
- D10 (2026-12-27, part 2): the test mail and the update check write no event, since they change nothing that is stored (SV-12.1 is about requests that change something). Their lines in `INSTANCE_ROUTE_RULES` say so.
- D11 (2026-12-27, part 2): a setting is the subject by its key, an email setting as `email.<field>`, all of the one kind `setting_changed`. Whether a value changed is judged on the settings in use, with the password decrypted: the same password entered again is no change, and a port that follows the security is one. Reason: the encrypted text differs at every save.
- D12 (2026-12-27, part 2): whoever accepts an invitation to a team's diagram writes `diagram_guest_joined` from outside the team, `diagram_access_given` from inside it, and `diagram_access_changed` when a lower grant is raised.

## Handoff

- Done: part 2. Every write of row A4 on a team's diagram, a guest who joins or leaves, and every changed setting write their event in their transaction. `INSTANCE_ROUTE_RULES` (`features/instance/route_rules.rs`) holds every route below `/instance`, `/instance/public` with the row `Anyone`.
- Not run yet: every new test of this part (`audit_events_of_diagrams.rs`, `audit_events_of_settings.rs`, `audit_secrets.rs`, and the unit tests in `src/`). Locally `cargo fmt --check`, `clippy --all-targets` on the server crate, and Prettier and ESLint pass; `bun run typecheck` was not run, since the WebAssembly modules are not built here. CI on this part's commit is still open.
- CI on part 1's commit (`dd988e08`), read just before the push that cancels the rest: nothing had failed, the server tests on PostgreSQL had passed, and the Rust jobs on Linux and Windows and the end-to-end jobs were still running. So part 1's tests on SQLite are first seen in this part's run.
- Checked by the adviser on part 2's files and commit (2026-12-27); its tests, and part 1's on SQLite, have not run to an end anywhere yet. Its diff is being read while part 3 runs.
- Left: parts 3 to 5. Part 3 first reads the check runs of the head commit and fixes what failed.
- For part 3:
  - `user-management` and part 4 add their routes below `/instance` as lines of `INSTANCE_ROUTE_RULES`, through `InstanceRouter`; a route without a line stops the server.
  - `AuditEvent::of_instance` with `AuditSource::by_user(...).from_address(client_address)` is an instance event; `InstanceSettingsService::save` shows how the address comes from the handler.
  - The test of SV-12.3 is `tests/audit_secrets.rs`; its requests and forbidden texts are in `tests/common/audited_requests.rs`. Add the accounts' requests there. SQLite's text of a row doubles every `'`, so a forbidden text must hold none.
  - `tests/common/audit_log.rs` reads the log (`stored_events`, `member_event`, `event_by`), empties it and hides it. `tests/common/diagram_requests.rs` and `instance_requests.rs` hold the requests of their tables.
- For part 4: the keys in `details` are `name`, `role`, `level`, `visibility` and `value` (each with `old` and `new`), `group` (`id`, `name`), `user_id`, `invitation_id` and `version_id`. A setting with empty details changed without saying to what. An invitation to a diagram has the diagram as its subject and its own id in `invitation_id`.
- For part 5: `diagram_guest_joined` and `setting_changed` are new kinds, `setting` a new subject type.
- PostgreSQL: a write of row A4 now locks the diagram's team (shared) before the diagram (`begin_administering_write`), since the event refers to the team and whoever deletes a team or removes a member holds it first. A save of settings locks `instance_settings` against another save, so the old value in the event is the one it replaces.
- Not logged by themselves: the unused invitations that go with a guest's removed grant, and an earlier invitation for the same email that a new one replaces.
- Decisions: D10 to D12 are new.
- Files: `src/features/audit/`, `src/features/instance/`, `src/features/email/` and the diagram, grant, invitation, sharing and version ports with both adapters, all in `crates/dbtablesketch-server/`; `scripts/ci/server-tests-on-both-databases.ts`.
- Open questions: a guest who deletes their account loses their level on a team's diagram without an event in that team's log. D6 names only memberships; should part 3 add `diagram_guest_left` there?
