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
- [ ] Part 2 The upgrade on SQLite
- [ ] Part 3 The upgrade on PostgreSQL
- [ ] Part 4 The backup page's commands, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/release-upgrades`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the upgrades run in the job `server tests (PostgreSQL 15)` and the backup page in `docker image`. Reason: the first has PostgreSQL and the built server, the second the image, and no required check is added.
- D3 (2026-12-29, adviser): the file of a release is `packages/file-format/fixtures/valid/every-field.dbts.json` as it stood at the release's tag. Reason: that release's own CI proved it to be its writer's exact output, and it has every field the format had.
- D4 (2026-12-29, adviser): "reads as before" means that every value the old side had is in the new one at its place, compared by id; fields the format has got since may be there too, and what an upgrade step changes on purpose is a short list with its reason. Reason: an equal text would forbid every new field, and a look at a few names would miss a loss.
- D5 (2026-12-29, adviser): betas have no section of their own in `CHANGELOG.md`, so the list of releases comes from GitHub; a test without the network looks only for the file of the workspace's version. Reason: the release pull request raises that version, so a forgotten file fails there already.
- D6 (2026-12-29, part 1): `missingFields` is in `scripts/release/`, and it also reports list entries with ids that changed their order. Entries that are new are not reported, and a problem gives a path, never a value. Reason: parts 2 to 4 run from `scripts/`, the order of tables and columns is part of what a person saved, and settings may hold secrets.

## Handoff

- Done: part 1. `fixtures/releases/` has the files of 0.1.0-beta.1 (format version 6) and 0.1.0-beta.2 (8), equal to the ones at the tags (`cmp`). Tests in both languages name DR-08.3 and read every file there. Prepare release copies the file (`release-files.ts add`), stages it, so the dry run lists it, and commits it.
- Checked here: format, lint, `cargo fmt --check` and `clippy` on the new Rust test pass; the type check passes but for `apps/web`, where this worktree has no built WebAssembly modules (`src/lib/core/wasm-modules/`, made by `bun run build:wasm`). CI builds them.
- Not run yet: every new test, since CI runs them: `missing-fields.test.ts`, `release-files.test.ts` (in `scripts/release/` and in `packages/file-format/src/`), `file_format_releases.rs`, and the new cases in `release-workflows.test.ts` and `workflow-gates.test.ts`. CI on part 1's commit was not waited for, and CI on the commit before it (`af6c1a6c`, only docs) was still running with nothing failed.
- Checked by the adviser on the commit `95a7262f`: both files are equal to the ones at the tags, both readers are tested, and Prepare release copies, stages and shows the new file.
- Left: parts 2 to 4.
- For part 2: first read the check runs of the head commit and fix what failed. `missingFields(before, after, changesOnPurpose)` and `diagramChangesOnPurpose(formatVersion)` are in `scripts/release/missing-fields.ts`; the paths in the second are those of one diagram document, so compare each document by itself. A change to `scripts/release/` does not run the Rust and server jobs: add the scripts used there to `scripts/ci/changes.ts` with their test.
- For part 3: `bun scripts/release/release-files.ts missing <versions or tags>` ends with 1 and names the releases without a file.
- 0.1.0-beta.3 was not published on 2026-12-29 while part 1 ran. When it is, and Prepare release has not added its file, take it from its tag (`fixtures/README.md`, A file of each release).
- Decisions: D1 to D6.
- Files: `packages/file-format/fixtures/releases/`, `packages/file-format/src/release-files.test.ts`, `crates/dbtablesketch-core/tests/file_format_releases.rs`, `scripts/release/missing-fields.ts`, `scripts/release/release-files.ts`, `.github/workflows/release-prepare.yml`.
- Open questions: none.
