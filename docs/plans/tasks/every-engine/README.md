# every-engine Every feature tested on each database engine (#1596)

The owner wants all features tested per database engine before the stable release (2027-01-02). The day before, #1594 was found: a PostgreSQL diagram switched to MySQL exports SQL that MySQL refuses, and no test saw it, since each template runs only on its own database. After this task a table says for every feature that depends on the database which test proves it on PostgreSQL, MySQL, MariaDB, SQLite and SQL Server, and no cell of it is empty. 1.0.0 waits for this.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue every-engine part N from docs/plans/tasks/every-engine/README.md.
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
| Worktree | `worktrees/every-engine` | 2027-01-02 |
| Branch | `feat/every-engine` from `origin/develop` at `13d14217`; each part pulls it first | 2027-01-02 |
| Commits | `<type>:[#1596] summary` | 2027-01-02 |
| Pull request | #1602 (draft; part 5 marks it ready) | 2027-01-02 |
| CI | every part | 2027-01-02 |
| Issues | #1596; part sub-issues #1597 to #1601 (label `part`) | 2027-01-02 |
| Criteria | DR-08.7, new, written by part 1; the tests also name the criterion of the feature they check (tests name them; the adviser ticks them at the fold) | 2027-01-02 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/every-engine`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1596] merge develop into feat/every-engine"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/every-engine/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A bug this task finds is mended in it, in both cores, with a test and a line in `CHANGELOG.md` under `[Unreleased]`. A large one gets an issue, and the adviser decides.
- Never weaken a check to make it pass. A thing an engine cannot do is listed with the reason and a source in the engine's own documentation.
- `website/` belongs to another session; leave it alone. `PROGRESS.md` stays the adviser's.
- No container is started on the laptop, and SQL Server runs in GitHub Actions only (its license terms are accepted there alone).
- Independent checks run side by side, in CI jobs that exist or in tests that run at the same time; no job gets more than about five minutes longer.
- Push once at the end of a part, and do not wait for CI there (owner, 2026-12-25). This goes before what the rules above and the part files say about pushing and waiting: tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from and fixes what failed there first. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

`docs/plans/engine-coverage.md`: the table of features and engines. A part that closes a gap puts its test file in the cell in place of `none yet (part N)`; `bun scripts/engine-coverage.ts` counts the cells and names what is wrong. Handoff carries the rest.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-table-and-every-type.md` | opus | #1597 | `docs/plans/engine-coverage.md`, the check that holds it, and every type of every engine on its real database |
| 2 | `part-02-every-switch.md` | opus | #1598 | All 20 switches, with the hard cases and the five templates, run on the engine they lead to |
| 3 | `part-03-the-way-round.md` | opus | #1599 | Export, run, dump with the engine's own tool, import, and compare |
| 4 | `part-04-the-same-walk-in-the-browser.md` | opus | #1600 | One Playwright spec that does the same steps in a diagram of each engine |
| 5 | `part-05-on-a-server-and-ready.md` | opus | #1601 | Diagrams of each engine through the server's features, and no gap left in the table |

## Status

- [x] Plan drafted 2027-01-02.
- [x] Part 1 The table of features and engines, and every type (2027-01-02; CI on its commit still open)
- [x] Part 2 Every switch from one engine to another (2027-01-02; CI on its commit still open)
- [ ] Part 3 Out and in again
- [ ] Part 4 The same walk in the browser on each engine
- [ ] Part 5 On a server, and ready

## Decisions

- D1 (2027-01-02, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/every-engine`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-02, adviser): the last beta does not wait for this task, 1.0.0 does. Reason: the owner asked for the tests before the stable release; what they find goes into 1.0.0.

## Handoff

- Done: parts 1 and 2. Part 2 merged `fix/mysql-conversion` (#1595) in, and its test of switched templates became the test of all 20 switches.
  - `every-switch-cases.ts` (in `apps/web/src/lib/core/ts-core/export/`) has each switch with the hard cases of its first database and the five templates; `sql-on-databases.test.ts` runs them in the job `sql`, once without sample data and once twice over with every option. `switch-hard-cases.ts` has the new hard cases of PostgreSQL and MySQL. `every-switch-cases.test.ts` switches there and back, and compares the report and the SQL of both cores.
  - The switch (`dialect-conversion/`): checks, indexed expressions and expressions in sample rows are converted (`convert-expression.ts`), a long text in a key gets a length, SQLite's free type names go by their affinity, more default functions are known, and rows get the numbers of a counter that is lost.
  - The export: what a database refuses is left out with a comment (`refused-by-database.ts`, `foreign-expressions.ts`, `cascade-paths.ts`), and arrays, bytes, offsets and booleans are written its way (`sql/sample-values.ts`). The Rust twins have the same names.
- Not run yet: everything of part 2 on MySQL, MariaDB, PostgreSQL 15 and 19 and SQL Server, all Rust (formatted, never compiled), svelte-check, the comparison of both cores, and the size budgets of the WebAssembly modules, which grew. On the laptop: the unit tests of the changed folders, eslint, the job's tests on SQLite, and the switches to PostgreSQL on an in-process PostgreSQL (PGlite) in the scratch folder, before `desk_floor_known` was added.
- CI of part 1's commit `a6f72750`, when part 2 ended: MySQL 8.4 passed, the other databases had not finished. The failures of `docker passed`, `release passed` and `website passed` there are jobs that were cancelled.
- Checked by the adviser on its commit, Handoff and decisions were read; nothing of it had run on a server yet
- Left: parts 3 to 5.
- For part 3: first read the check runs of part 2's commit. Likely to fail, in this order:
  - Rust that does not compile or clippy refuses, then `every-switch-cases.test.ts` where the cores differ.
  - MySQL may refuse the check `desk_floor_known`: its column has a foreign key with `ON DELETE CASCADE`. The manual forbids checks on columns of every action, this code only of those that change the column. If it is refused, add `cascade` on delete to `changedColumnIds` and `changed_column_ids`.
  - SQL Server: `CascadePaths` takes both actions of a foreign key as one way, which may leave out more than it must.
- Known limits: a function in a check that no list knows is kept as it is, and so is a sample value that calls one, such as `ST_GeomFromText`. MySQL's shapes other than `point` and `polygon` have no type in PostgreSQL without PostGIS. The types of `every-type-cases.ts` are not switched.
- MySQL's missing `SET DEFAULT`, which part 1 noted for part 3, is done.
- Decisions: D1 to D2.
- Files: those above, `packages/core-protocol/fixtures/dialect-conversion/expressions.json`, `docs/plans/engine-coverage.md` (note 16).
- Open questions: none.
