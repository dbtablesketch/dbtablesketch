# Part 5: On a server, and ready

## Goal

Self-Hosted treats every engine alike, and the table is full.

## Read first

1. This plan's README and part 4's Handoff.
2. `crates/dbtablesketch-server/tests/`, the tests of the API, MCP and proposals.
3. `docs/plans/engine-coverage.md`.
4. The files the Code section names.

## Known facts

- The server keeps its own data in SQLite or PostgreSQL; that is another thing and has its own jobs (`rust tests (SQLite)`, `server tests (PostgreSQL 15)`). Here it is about the engine a diagram is for.
- Run 53205058243 (on 418c58c5) is still open: do not push before it has ended, a push cancels it. Build this part first, then read the run, mend what it found, and push everything together.
- Do not wait for CI with a watcher. When everything is written and only CI is left, commit, say so in Handoff and end your turn; the adviser comes back to this session with the results.
- Light checks may run here, one at a time, through the shared lock: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>` (eslint, prettier, the vitest or bun test files you changed). No svelte-check, Playwright, cargo or whole builds.
- The repository is dbtablesketch/dbtablesketch; use that name with gh.

## Code

- For a diagram of each engine: make it from SQL and from DBML through `/v1`, read it as JSON, DBML and SQL, propose a change that uses a type of that engine through MCP and apply it, refuse one with a type it does not have as the app does, restore a version after a switch.
- The check of the table now fails on `none yet`. Fill or explain the last cells.
- `docs/wiki/editor/databases.md` and `import.md` say what was found to be lost, if they do not yet.
- The pull request's description: what was found and mended, by engine.

## Steps

1. `git pull` on `feat/every-engine`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- `docs/plans/engine-coverage.md` has no `none yet`, and CI holds it
- Every bug found is mended, or has an issue and a line for the owner
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
