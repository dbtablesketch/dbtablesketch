# audit-log Who did what with access, teams, accounts and settings (#1063)

An audit log for server mode (decision D25). Each change of access, of a team, of an account or of the instance's settings writes one event in the transaction of the change. The instance admin reads the instance's events, a team's owners and admins read the team's, and both can filter and export them. It covers SV-12 in `docs/plans/acceptance/07-platform.md`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue audit-log part N from docs/plans/archive/audit-log/README.md.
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
- [x] Part 5 The pages (2026-12-27; the pull request is marked ready once every check on its head commit has passed)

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
- D20 (2026-12-27, part 5): `totalGzipBytes` goes from 950,000 to 960,000 for the audit logs' pages and their preview. Reason: 956,642 bytes measured, 13,791 more than before this part.
- D21 (2026-12-27, part 5): one page component shows both logs, and the page's address holds the filters (`person`, `kind`, `from`, `until`), as an id and days, never a name. An address with a filter nobody can choose on the page is read without it.
- D22 (2026-12-27, part 5): a deleted team, diagram or account is told with its id below the sentence, so that two of them can be told apart. An invitation that is no longer pending says somebody.
- D23 (2026-12-27, part 5): a plain member who opens the team's log reads the server's words, "Your role in this team does not allow this.", with the way back to the team; whoever is not the instance admin is sent from `/settings/audit` to `/settings/account`, as from `/settings/instance`.

## Handoff

- Done: part 5, the last one. `/settings/audit` and `/settings/teams/<team id>/audit` with filters, Show more and the export; Audit log in the settings navigation of the instance admin and on the team's page for its owners and admins; Keep log for days in `/settings/instance`; the preview at `/design-preview/audit/<state>` (`instance`, `team`, `empty`, `failed`; a filter that leaves nothing is `team?until=2020-01-01`).
- Not run on the laptop: every new test (`describe-audit-event.test.ts`, `audit-filters.test.ts`, `audit-log-state.svelte.test.ts`, `audit-client.test.ts`, one in `instance-settings-client.test.ts`, `tests/server/audit-log.spec.ts`, `tests/e2e/audit-log-preview.spec.ts`). They run in CI; the pull request is marked ready only when all of its checks have passed.
- Local checks that pass: `bun run check`, `cargo fmt --check` and `clippy` on the one Rust test file that changed.
- CI on `7fb983c8`, read before the push of this part: the server tests on PostgreSQL 15 passed. CodeQL failed with two alerts on `tests/audit_reading.rs` (a message of a failed assertion could print a person's id); the messages no longer do.
- `describe-audit-event.test.ts` reads the server's `kind.rs`: a new kind there fails it until the table in `describe-audit-event.ts` and the name in `audit-messages.ts` have it.
- The pictures of the preview were looked at in the light and the dark theme and at a width of 360.
- `table-cap-field.svelte` is `number-setting-field.svelte` now, for both numbers of the instance settings.
- Bundle: 956,642 bytes of a budget of 960,000 (D20).
- The exact time of an event is only in the tooltip of its time and in the export.
- Left: for the adviser, check, merge, tick SV-12.3 to SV-12.8 and fold. The changelog has its line.
- Files: `apps/web/src/lib/features/audit/`, `server-api/audit-client.ts`, `i18n/audit-messages.ts`, `features/design-preview/preview-audit.*`, the three routes, `tests/server/audit-log.spec.ts`, `tests/e2e/audit-log-*.ts`, `performance-budgets.json`.
- Decisions: D20 to D23 are new.
- Open questions: none.
