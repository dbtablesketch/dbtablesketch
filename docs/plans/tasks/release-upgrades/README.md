# release-upgrades Every published release upgrades (#1270)

Task B2 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b). A person who runs a published release puts the new one in its place and finds everything as it was. CI proves it for every release there is, by reading the list from GitHub, so each later beta is checked with no further work.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue release-upgrades part N from docs/plans/tasks/release-upgrades/README.md.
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
| Worktree | `worktrees/release-upgrades` | 2026-12-29 |
| Branch | `feat/release-upgrades` from `origin/develop` at `8dd62d14`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#1270] summary` | 2026-12-29 |
| Pull request | #1300 (draft; part 4 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #1270 (DR-08); part sub-issues #1296 to #1299 (label `part`) | 2026-12-29 |
| Criteria | DR-08.1 to DR-08.3; DR-08.4 to DR-08.6 are other tasks of milestone 1.0.0 (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/release-upgrades`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1270] merge develop into feat/release-upgrades"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/release-upgrades/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- No CI job is added: the steps go into jobs that exist. A new job is a new required check, which would block every other open branch until it has develop.
- Every step stands behind the area its job has already (`scripts/ci/changes.ts`), and new inputs are added there with their test in `workflow-gates.test.ts`.
- Passwords and database passwords are made at run time. Neither they nor a session cookie are printed, also not in a failure.
- Downloads go through `SHA256SUMS` of the same release before anything is started.
- Nothing here publishes, logs in to a registry or changes a release. No version is written by hand.
- A check that finds a real fault in the upgrade is not made weaker: the fault is fixed here when it is small, else the part ends as blocked with what it found.
- Decisions are pure functions with unit tests that name their criterion, as in `scripts/release/release-decisions.ts`; a test in `release-workflows.test.ts` or `workflow-gates.test.ts` proves that the workflow runs the script.
- `docs/wiki/` changes only where a command on the backup page is wrong.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-files-of-releases.md` | opus | #1296 | One `.dbts.json` for each release that both readers open whole, and Prepare release adds the next (DR-08.3) |
| 2 | `part-02-upgrade-on-sqlite.md` | opus | #1297 | CI starts each release's binary, fills it over its own API and upgrades it with the new one (DR-08.1, SQLite) |
| 3 | `part-03-upgrade-on-postgresql.md` | opus | #1298 | The same for PostgreSQL, and an old binary refuses the new database (DR-08.1) |
| 4 | `part-04-backup-page-and-ready.md` | opus | #1299 | CI runs the page's own commands for SQLite in Docker and PostgreSQL with Compose, then goes back a release (DR-08.2) |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 A file of each release (2026-12-29; CI on its commit still open)
- [x] Part 2 The upgrade on SQLite (2026-12-29; CI on its commit still open)
- [x] Part 3 The upgrade on PostgreSQL (2026-12-29; CI on its commit still open)
- [ ] Part 4 The backup page's commands, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/release-upgrades`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the upgrades run in the job `server tests (PostgreSQL 15)` and the backup page in `docker image`. Reason: the first has PostgreSQL and the built server, the second the image, and no required check is added.
- D3 (2026-12-29, adviser): the file of a release is `packages/file-format/fixtures/valid/every-field.dbts.json` as it stood at the release's tag. Reason: that release's own CI proved it to be its writer's exact output, and it has every field the format had.
- D4 (2026-12-29, adviser): "reads as before" means that every value the old side had is in the new one at its place, compared by id; fields the format has got since may be there too, and what an upgrade step changes on purpose is a short list with its reason. Reason: an equal text would forbid every new field, and a look at a few names would miss a loss.
- D5 (2026-12-29, adviser): betas have no section of their own in `CHANGELOG.md`, so the list of releases comes from GitHub; a test without the network looks only for the file of the workspace's version. Reason: the release pull request raises that version, so a forgotten file fails there already.
- D6 (2026-12-29, part 1): `missingFields` is in `scripts/release/`, and it also reports list entries with ids that changed their order. Entries that are new are not reported, and a problem gives a path, never a value. Reason: parts 2 to 4 run from `scripts/`, the order of tables and columns is part of what a person saved, and settings may hold secrets.
- D7 (2026-12-29, part 2): the scripts of the upgrade import no package, so not `release-assets.ts` (it needs `ajv`): the job installs none. A unit test compares the archive's name with the one `release-assets.ts` gives. Reason: no slower job.
- D8 (2026-12-29, part 2): which instance settings are changed follows from the ones the old server lists, not from its version; a setting without another value in `changedSettings` stays at its default, is still compared, and is named in the summary line. Reason: a release with a new setting then needs no line here to pass.
- D9 (2026-12-29, part 3): whether an old server has to refuse follows from the newest migration in the database before and after the upgrade. When both are the same, the script says so in the summary line and does not start the old server. Reason: right after a release the new server has no migration that the release lacks, and the job would fail on every branch until the next one.
- D10 (2026-12-29, part 3): the address of the PostgreSQL server comes in the variable `DBTABLESKETCH_UPGRADE_DATABASE_URL`, and without it the script ends with its usage. Reason: an argument is seen in the list of processes, and PostgreSQL must not be left out silently.

## Handoff

- Done: part 3. `release-upgrades.ts` upgrades each release on SQLite and then on PostgreSQL, with the same code; `upgrade-databases.ts` makes a PostgreSQL database for each upgrade and drops it afterwards. After the upgrade the old binary is started once more: it has to end with code 1 and `was migrated by a newer version`, and the new server then has to answer everything as before. A published release without its diagram file fails, one in the making passes (`missingFileProblem`, DR-08.3).
- Checked here: format, lint and the type check of `scripts/`. The type check of `apps/web` finds only the WebAssembly modules that are not built in this worktree. No Rust changed.
- Not run yet: the upgrade on PostgreSQL and the refusal (only CI can), `upgrade-databases.test.ts`, the new cases in `release-upgrades.test.ts` and `workflow-gates.test.ts`. CI on part 3's commit was not waited for.
- Part 2 on its commit `decc3432`: the job `server tests (PostgreSQL 15)` passed, with an `ok` line for 0.1.0-beta.1 (11 answers) and 0.1.0-beta.2 (14 answers), and so did `js` with its unit tests. The job took 14 min 48 s (20 min 19 s on `develop` before). The upgrades took 2 s, but the step 33 s, since a timer of 30 s kept the script alive; part 3 clears it. No check had failed when part 3 pushed; `rust`, `server e2e`, `performance` and two e2e shards were still running, and the push cancelled them.
- 0.1.0-beta.3 was not published yet when this part ended: when it is, take its diagram file from its tag (`fixtures/README.md`, A file of each release). Without it the step fails, with its name.
- Checked by the adviser on the commit `19ad8884`, read whole: one code for both databases, the old server refuses and changes nothing, no address in a failure. Part 2's `ok` lines are in the log of `decc3432`; those of part 3 have yet to come.
- Left: part 4.
- For part 4: first read the check runs of the head commit. In the log of `server tests (PostgreSQL 15)`, the step "A server of every published release is upgraded, on SQLite and PostgreSQL (DR-08.1, DR-08.3)" has to show two `ok` lines for each release, each with "the old server refuses the new database"; that is what part 3's Done when still waits for.
- For part 4: `smoke-test-binary.ts` has a free port and a health check like the ones here, but they are not exported, and a change to that file builds all release binaries on every push.
- Decisions: D1 to D10.
- Files: `scripts/release/upgrade-databases.ts`, `scripts/release/release-upgrades.ts` and their tests, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`, `.github/workflows/ci.yml`; from before `scripts/release/published-releases.ts`, `scripts/release/missing-fields.ts`, `scripts/release/release-files.ts`, `packages/file-format/fixtures/releases/`.
- Open questions: none.
