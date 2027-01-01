# Part 3: DBML editor, PostgreSQL and MySQL

## Goal

Who works with DBML or with one of the two databases finds what is special for them.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/wiki/reference/dbml.md` and `docs/wiki/editor/code-mode.md`.
3. `docs/wiki/editor/databases.md`.
4. The files the Code section names.

## Known facts

- Typed most: dbml editor (online, free, open source), dbml viewer, dbml to sql, sql to dbml; postgresql er diagram (tool, generator, online), mysql er diagram (generator, online).
The adviser merged `feat/landing-seo` at `b73d9356` into the branch (a test that looks for noindex itself), not pushed yet: it goes with this part's push. No other change to the plan.

## Code

- Three entries in `searchPages`, each with an example of its own, not one schema with other types: PostgreSQL with schemas, `uuid`, `jsonb`, an enum type and a partial index as far as the docs say they are kept; MySQL with `unsigned`, `enum`, and `AUTO_INCREMENT`; DBML with a group, a note and both directions, DBML to SQL and SQL to DBML.
- PostgreSQL and MySQL each say how to get the SQL out of a running database (`pg_dump --schema-only`, `mysqldump --no-data`), as the docs have it.
- What the app does not keep stands on the page in one honest line.

## Steps

1. `git pull` on `feat/search-pages`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- No two pages share a paragraph, and a test compares the texts
- Each example imports without a warning that the page does not name
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
