# Part 4: The same walk in the browser on each engine

## Goal

What people click works the same on every engine, not only on PostgreSQL and MySQL.

## Read first

1. This plan's README and part 3's Handoff.
2. `apps/web/tests/e2e/dialect-sqlserver.spec.ts`, `dialect-sqlite.spec.ts` and `dialect-mariadb.spec.ts`.
3. `docs/plans/engine-coverage.md`.
4. The files the Code section names.

## Known facts

- CI runs the app's specs in six shards by test, so a test for each engine is spread out by itself. Each test opens its own page.
- The repository is at `dbtablesketch/dbtablesketch` since 2027-01-02 (#1616). Use that name in `gh` commands.
- Part 3's last commit has an open CI run with the first results of the browser, server and performance tests on parts 2 and 3. Do NOT push while it runs. Build this part meanwhile and commit it locally; read the run when it has ended, mend what it found, then push everything together.
- `every-platform` (#1603) changes specs for Windows and macOS at the same time: write the new spec so that it runs there too, with `ControlOrMeta` for keys and no wait by time.
- Docker, Release and Website runs on this branch may be cancelled by the adviser; that is no failure.

## Code

- `apps/web/tests/e2e/every-engine.spec.ts`: for each engine a few tests with the same steps from one table of values: make the diagram, add tables and columns with the engine's own types, a default, an enum where there is one, a check, an index, a relationship with an action, auto increment or identity; the Issues panel names a type the engine lacks; code mode suggests the engine's types and a change there reaches the canvas; save, reload and find it unchanged; import a small dump; copy the exported SQL; switch to another engine and undo.
- The tools of the start page with the engine chosen where they have a choice.
- Mend small things that fail; write a larger one into Handoff with the steps to see it.

## Steps

1. `git pull` on `feat/every-engine`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each step passes for all five engines in CI, or the table says why the engine has none
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
