# Part 1: The table of features and engines, and every type

## Goal

Nobody has to guess what is tested on which engine, and each type the app offers is one the database takes.

## Read first

1. This plan's README.
2. `.github/workflows/ci.yml`, the job `sql`.
3. `apps/web/src/lib/core/ts-core/export/sql-on-databases.test.ts` and `database-under-test.ts`.
4. `docs/wiki/editor/databases.md`.
5. `docs/plans/acceptance/08-distribution-website.md`, DR-08.
6. The files the Code section names.

## Known facts

- The job `sql` runs on MySQL 8.4, MariaDB 12.3, PostgreSQL 15 and 19, SQLite 3 and SQL Server 2022. It runs SQL, Laravel, Blueprint and AdonisJS exports of fixtures, checks and identity columns.
- Specs in `apps/web/tests/e2e` that name an engine in their text: many for PostgreSQL and MySQL, 12 for MariaDB, 11 for SQLite and 11 for SQL Server (counted 2027-01-02 by a search for the name, so a hint and no proof).
- The app's own core is the Rust one as WebAssembly; the tests on the databases use the TypeScript core. Conformance tests hold the two together (verify that they cover the exports and the switch).

## Code

- `docs/plans/engine-coverage.md`: a row for each feature that depends on the database and a column for each of the five engines; a cell names the test file, or `none yet (part N)`, or why the engine has no such thing. Rows at least: type list, default values, enums, auto increment and identity, unsigned, arrays, schemas, primary, unique and foreign keys with their actions, indexes (kinds, partial, expression, prefix), checks, comments, sample data, SQL import, detection, import into a diagram, SQL export with each option, switching, Laravel, Blueprint, AdonisJS and Rails, DBML with `database_type`, code mode's suggestions and errors, the Issues panel's rules, column templates, templates, the docs view, compare and patch links, prompts for AI, the formatter, and on a server the API, MCP, proposals and versions.
- Find what is there by reading the tests, not by searching for the engine's name alone.
- DR-08.7 in `acceptance/08-distribution-website.md`, unticked, with its count in `acceptance/README.md`: every feature in that table has a passing test on each engine that has the feature, and a script holds the table to it.
- `scripts/engine-coverage.ts` with a test, run by the job `acceptance` or `js`: it reads the table and fails when a named file does not exist, when a cell is empty, and (from part 5 on) when one says `none yet`.
- Every type: a test for the job `sql` that makes one table with a column of every type in the engine's catalog (with its usual parameters, and for arrays one dimension where the engine has them), exports it and runs it. Types that need an extension or cannot be a column are listed with the reason.
- The same for every default the app offers or converts, and every kind of index.

## Steps

1. `git pull` on `feat/every-engine`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The table has a row for each feature above and no empty cell
- Every type, default and kind of index of each engine ran on that engine in CI, or is listed with the reason
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
