# Part 3: Out and in again

## Goal

What the app writes and what the database really has are the same, and the app reads it back.

## Read first

1. This plan's README and part 2's Handoff.
2. `apps/web/src/lib/core/ts-core/export/laravel-on-databases.test.ts`: it dumps and imports already.
3. `docs/wiki/editor/import.md`.
4. The files the Code section names.

## Known facts

- Tools: `pg_dump --schema-only`, `mysqldump --no-data`, `mariadb-dump --no-data`, `sqlite3 .schema`. SQL Server has no such tool on the command line of its image; see how the migration tests read its schema (`laravel/sqlserver-schema.ts`).
- CI run 53188082481 is on part 2's commit `06fca43d`. Do NOT push while it runs: a push cancels it, and nothing of part 2 has run on MySQL, MariaDB, PostgreSQL or SQL Server yet, nor has its Rust been compiled. Write this part's code meanwhile and commit it locally.
- As soon as `rust (ubuntu-latest)` has a result, mend what it says; then the jobs `sql`, `js` and the comparison of both cores. `~/prefetch/dbtablesketch/adviser/job-log.sh <job id>` reads a job's log, also while the run goes on. Once every job you need has a result, push everything together.
- This part ends only when the jobs `sql` of all six databases, `rust (ubuntu-latest)` and `js` have passed on a commit with parts 1 to 3. Parts 4 and 5 stand on that. This goes before what the rules say of not waiting.
- The size budgets of the WebAssembly modules grew: make them small first, then raise them to what is needed, with the numbers in Handoff.
- The Docker, Release and Website runs on this branch are cancelled by the adviser and are no failures.

## Code

- For each engine: export the hard cases and the templates, run them, dump, import the dump, and compare tables, columns with types and defaults, keys, indexes, relationships with their actions, enums, checks and comments with the diagram.
- What the import is known to lose stands in one list for each engine, with the sentence of the docs that says so. Anything else is a bug: mend it.
- The same dump with no engine chosen: the detection finds the right one.

## Steps

1. `git pull` on `feat/every-engine`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The way round holds for all five engines, and each known loss is in the docs
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
