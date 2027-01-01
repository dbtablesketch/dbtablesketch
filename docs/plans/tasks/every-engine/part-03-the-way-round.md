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
