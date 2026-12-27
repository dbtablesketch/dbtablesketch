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
- [x] Part 4 Reading, keeping and exporting (2026-12-27; its tests run in CI only, see Handoff)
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
- D16 (2026-12-27, part 4): the filter by person finds what they did and what is about them: events with them as the subject, those whose `details` name them (their level on a diagram, a version they tagged) and failed sign-ins to their account. An event has at most one such person, stored in `concerned_user_id`, a new column of the unreleased migration 0015. Reason: one statement for both databases, without reading JSON for every event.
- D17 (2026-12-27, part 4): an export writes `team_log_exported` or `instance_log_exported` with the kind of file, not with its filters. An export without a `format` is CSV. It holds the events from before the moment it began, so never its own.
- D18 (2026-12-27, part 4): the search for people answers names only, never an email: the log can name people who left the team, and whoever reads it may not know their address of today. Deleted accounts are not in it.
- D19 (2026-12-27, part 4): an export that fails on the way breaks the download off, so that half a log never looks like a whole one.

## Handoff

- Done: part 4. `GET /api/instance/audit` and `GET /api/teams/{team_id}/audit`, each with `/people` and `/export`; the setting `audit_days`; the daily clean-up, which runs when the server starts and then every 24 hours.
- Not run yet: every new or changed test of this part (`audit_reading.rs`, `audit_export.rs`, `audit_clean_up.rs`, the unit tests in `src/features/audit/`, the lists in `guards.rs` and `guests.rs`, the export in `audit_events_of_teams.rs` and `audit_events_of_settings.rs`, `audit_days` in `instance_settings.rs` and in the two settings specs of `apps/web/tests/server/`, and `update_check_daily.rs`, whose timer moved to `tests/common/clock_advancing_timer.rs`). Locally `cargo fmt --check`, `clippy --all-targets`, and Prettier and ESLint on the changed TypeScript files pass; `bun run typecheck` was not run, since the WebAssembly modules are not built here. CI on this part's commit is still open.
- CI on part 3's commit (`8389ccfb`), read just before the first push of this part: `server tests (PostgreSQL 15)` failed in one test, `sv_12_2_each_change_of_an_account_writes_one_event_with_the_client_address`, whose helper read a new account's `id` where the answer has `user.id`. It is fixed in a commit of its own (`2fc395ca`), not yet seen to pass. The other 604 passed. The Rust jobs on Linux and Windows, `server e2e` and four e2e shards were still running, and the push can have cancelled them.
- Checked by the adviser on part 4's files, commits and numbers (2026-12-27): a page takes at most 3.6 ms with 100,000 events; its tests have not run yet. Its diff is being read while part 5 runs; what is found comes to that tab.
- CodeQL on `7fb983c8` failed: a failed assertion in `tests/audit_reading.rs` could print a person's id. Fixed in a commit of its own.
- Left: part 5. It first reads the check runs of the head commit and fixes what failed.
- Time with 100,000 events in one log, the median of 7 requests through the router, server code optimized, on GitHub's Linux runner (SQLite / PostgreSQL 15; the measurement is taken out again):

  | Request | A team's log | The instance's |
  |---|---|---|
  | First page of 50 | 1.4 / 3.6 ms | 1.5 / 3.2 ms |
  | A page near the end | 1.4 / 3.3 ms | 1.5 / 2.8 ms |
  | A person with every event | 1.4 / 3.1 ms | 1.5 / 2.3 ms |
  | A person with no event (reads the whole log) | 24 / 22 ms | 22 / 16 ms |
  | People to filter by | 53 / 60 ms | 47 / 47 ms |
  | The whole export as CSV | 610 / 416 ms | 686 / 406 ms |

  So neither the filter by person nor the search has an index of its own.
- For part 5, the list: `{ events, next_cursor }`, the newest first, 50 at a time; send `next_cursor` back as `cursor`, null on the last page. Filters are `person_id`, `kind`, `from` (included) and `to` (not included), both RFC 3339 moments, so a day in the reader's time zone is its start and the start of the next day; a `+` in an offset is sent as `%2B`. What cannot be read answers 422 `invalid_fields` under the field's name, a kind of the other log too (`audit_kind_unknown`).
- For part 5, an event: `id`, `at`, `kind`, `person` (`id`, `name`, `is_deleted`; null for the operator and for a failed sign-in), `subject` (`type`, `id`, `name`, `is_deleted`), `details` as before, `concerned_person` (as `person`: whom `details.user_id` names) and `invited_email` (the invitation in `details.invitation_id`). `client_address` is only there in the instance's log, and not when the event has none.
  - A name is the one of now, null when it is gone. The page writes Deleted account; the CSV file does so itself.
  - An invitation's name is its email while it is pending; used, revoked and expired ones are `is_deleted`. A setting and the instance have no name and are never deleted. A deleted team has only its id.
  - An account from before names were asked for has the empty text as its name.
  - A new subject type is `instance`; `details.format` is `csv` or `json`. The list of all kinds is `AuditKind::ALL` in `src/features/audit/kind.rs`.
- For part 5, the people: `/people?search=` answers at most 20 `{ id, name }` by name, compared without case, all of them without a search.
- For part 5, the export: `/export?format=csv` or `json` with the same filters, as a plain link; the file is `audit-log-<day in UTC>.csv`.
- For part 5, the setting: `audit_days`, a whole number, 365 at first, 30 to 3650, else `audit_days_invalid`. `instance-settings-client.ts` does not know it yet. The changelog has no line for the log yet.
- For tests: `insert_events` in `tests/common/audit_log.rs` stores any number of events, three days older than the clock. With the fixed clock an export leaves out what was written at the same moment, so move the clock on first.
- `futures-util` is a direct dependency of the server now, in the version that was in `Cargo.lock` already.
- Decisions: D16 to D19 are new.
- Files: `src/features/audit/`, `src/features/instance/`, `src/features/teams/route_rules.rs`, `src/state.rs`, `src/routes.rs`, `src/main.rs`, `src/infrastructure/db/` and both migrations 0015, all in `crates/dbtablesketch-server/`; `docs/plans/06-data-model.md`; `scripts/ci/server-tests-on-both-databases.ts`.
- Open questions: none.
