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
- Commit only to `feat/every-engine`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/dbtablesketch/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1596] merge develop into feat/every-engine"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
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
- [x] Part 3 Out and in again (2027-01-02; the jobs `sql` of all six databases, `rust (ubuntu-latest)` and `js` passed on `2eb9f3b9`)
- [x] Part 4 The same walk in the browser on each engine (2027-01-02; not run in CI yet)
- [ ] Part 5 On a server, and ready (written 2027-01-02; CI, what it finds and `gh pr ready` are left)

## Decisions

- D1 (2027-01-02, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/every-engine`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-02, adviser): the last beta does not wait for this task, 1.0.0 does. Reason: the owner asked for the tests before the stable release; what they find goes into 1.0.0.
- D3 (2027-01-02, part 3, by the adviser's rule): the size limits of the WebAssembly modules move between modules and their sum stays 2,000,000 bytes. Core goes from 506,100 to 515,000 (511,508 measured) and export from 283,000 to 288,000 (284,067 measured, 1,337 less than after part 2, since the export shares the cascade rule of the Issues panel). The room is from import, 820,000 to 770,000 (758,211 measured), and core and import together, 1,290,000 to 1,285,000 (1,269,719 measured). Reason: no more could be saved without leaving out what a switch converts.

## Handoff

- Done: parts 1 to 4, and everything of part 5 that is written here. Parts 4 and 5 are pushed up to `e81ddf22`, which run 53213853436 tests.
  - `crates/dbtablesketch-server/tests/diagram_dialects.rs`, for a diagram of each database: made from DBML through `/v1`, read there as JSON, exported as SQL and DBML and made again from both; a column of its own type proposed at `/mcp` and applied, and one of another database's type, which the review lists as an issue and the person declines; and a version from before a switch restored after a switch to each of the other four.
  - `mcp_reading.rs` reads the online shop of all five databases.
  - `docs/plans/engine-coverage.md` has no gap: 244 cells with tests, 26 that do not apply. The script and its test now refuse `none yet`.
  - `docs/wiki/editor/databases.md` says what the SQL of a switched diagram leaves out. `import.md` had its part already.
  - Nothing in the server had to be mended so far.
- Differs from the part file: `/v1` answers JSON and Markdown alone, so SQL and DBML are read with the core's exporters, as the app does. A type of another database is refused neither by the app nor by the server: the review says that the database lacks it.
- Run on the laptop, and passed: the test of the coverage table, rustfmt and prettier on the changed files. What `diagram_dialects.rs` expects of types, SQL, issues and restoring was compared with the WebAssembly modules that `worktrees/every-platform` has built, which are of another branch.
- Proven by run 53213853436 on `e81ddf22`: all Rust compiles and its tests pass, `diagram_dialects.rs` too, in `rust tests (SQLite)` (2,994 tests) and on PostgreSQL 15; the jobs `sql`, `js`, `wasm` and `performance`, and every e2e job but app 3/6, the five `server e2e` too.
- Not run yet: clippy and every later step of the job `rust (ubuntu-latest)`, which stopped at its format check, and the code mode test of `every-engine.spec.ts` behind the step that failed.
- Mended from run 53213853436: `dbml/diagnostics_tests.rs` was not laid out as rustfmt wants, now all Rust files of the branch are checked; and CM-06.2 CM-05.4 in `every-engine.spec.ts` put the cursor in the comment that shows the syntax, which has the same `email` line as the blog, so it typed outside of a table, where no types are offered. The app was right; the test now looks for the line with the line break before it.
- Mended from run 53205058243, job e2e (app 5/6), PG-09.8 in `saving-linked-folder-preview.spec.ts`: a closed dialog keeps the focus while it fades out, so a shortcut pressed then was lost, in both editors and on develop too. `isKeyOfMenuOrDialog` in `apps/web/src/lib/commands/shortcuts.ts` lets Ctrl/Cmd shortcuts through then. It is a commit of its own, which #1617 can take. Its unit tests passed on the laptop, and the browser test in run 53213853436 (app 5/6).
- Mended from run 53205058243, job performance, `export-speed.spec.ts` with 2,000 tables: it was this branch, not the runner. SQL took 245 to 355 ms where green jobs took 103 to 263, while Markdown in the same job took the usual 145 to 170. Since part 2 the writer took out what PostgreSQL refuses too, by looking for each table in all relationships and for each relationship in all tables, and copied every table twice. On the laptop a module built from this branch during part 3 took 142 ms and one of `every-platform`, without the change, 56; without relationships it was not slower. Now each search is a lookup, the refused actions are worked out once and a diagram of which nothing is refused is not copied (`taken_by_database` in `export/refused_by_database.rs`). Run 53213853436 shows it: 112 to 137 ms, with Markdown at 135 to 161, and `export.wasm` has 288 kB with gzip.
- CI: run 53205058243 on `418c58c5` was cancelled by the adviser, since it tested old code; the two failures above are all it showed. Run 53213853436 on `e81ddf22` ended with the two failures above alone. Then #1617 (`chore/repository-move`, `8dcd2a9b`) was merged into this branch, since it goes to develop first: its changelog with this branch's lines in its short style, and its `isKeyOfMenuOrDialog`, which does for a closed menu what this branch's did for a dialog. Run 53227535511 of that push was cancelled by the adviser, since #1617 got a fix of two tests (`7798f721`), which is merged in too. The run of the push with it is the first one that tests both.
- Left: in this order, read the run of the push with the merge and mend what it finds; when every check on the head commit has passed, CodeQL too, set the description of #1602 from `~/prefetch/dbtablesketch/every-engine/pull-request.md` (add what CI still finds), run `gh pr ready 1602` and tick part 5.
- Known limits: the export dialog has no Copy, so the browser test reads the SQL from the download. SQLite's `.schema` of plain tables has nothing that only SQLite writes, so the import takes the diagram's database, which the docs say. The dumps of MySQL and MariaDB are read by the TypeScript core alone in the job `sql`; the Rust core reads the recorded ones of `packages/core-protocol/fixtures/sql-import/`. A function in a check or a sample value that no list knows is kept as it is.
- Decisions: D1 to D3.
- Files: those above, `crates/dbtablesketch-server/tests/common/live_client.rs`, `performance-budgets.json` (D3).
- Open questions: none.
