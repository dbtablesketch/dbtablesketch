# Part 9: Nothing kept, nothing told, and ready

## Goal

What a person asked is on no disk of the server, and a person can try a real provider.

## Read first

1. This plan's README and part 8's Handoff.
2. AI-06.2 and AI-09.2 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, What the tests prove, and what they do not.
4. The Handoffs of parts 1 to 8 (`git log -p docs/plans/archive/assistant-server/README.md`).
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/tests/common/captured_logs.rs` reads the log at `trace`; `tests/audit_secrets.rs` and `tests/api_token_secrets.rs` read every table.
- The proposal in AI-06.2's data needs `proposals-server`: when it has merged, put one in, else leave a line in Handoff.
- The script runs with Bun, is never run by CI and takes the key from the environment.
- Do this first, before the rule below: #1385 has merged, so merge develop (`git merge origin/develop -m "chore:[#191] merge develop into feat/assistant-server"`) and push at once, with the handover commit. The run on the commit named below is an old set of jobs on a disk that can fill, and nothing of parts 7 and 8 was compiled yet: the new run has to say what fails there while you write this part. From then on hold your next push until `rust tests (SQLite)`, `rust (ubuntu-latest)` and `server tests (PostgreSQL 15)` on that merge have ended.
- The jobs now: `rust tests (SQLite)` has the Rust tests, `rust (ubuntu-latest)` the lints, `server e2e build` and `server e2e (1/5)` to `(5/5)` the Playwright tests against the server.
- `proposals-server` has four parts left, so this task probably merges first and keeps migration 0026. AI-06.2's proposal then waits: name it in Handoff. The bound on `table.duplicate` comes with `proposals-server` too; until then nobody can reach the assistant in a release, since its section is in no build for users.
- `NOTICE` and the Apache License 2.0 come with #1389. The script that tries a real provider names no license.
- As the last part you wait for every check on your head commit, then `gh pr ready`. The adviser merges.
- Begin with the check runs of `b0d23bbd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/tests/assistant_privacy.rs` (new), `scripts/assistant/try-real-provider.ts` and its test (new), `docs/plans/10-architecture.md`, `docs/plans/06-data-model.md`, `docs/plans/11-ui-architecture.md`.

1. **AI-06.2**: sample rows, versions, discussions, a team, people, name and mail; none in a request or a header.
2. **AI-09.2**: every table and the log after a chat with both kinds.
3. **`try-real-provider.ts`**: the ten requests of D32, what is written where, tested against the fake answers.
4. **The docs** as it was built. Handoff has, criterion by criterion, which test proves it and what waits for `assistant-panel`: the events, the refusals, how a suggestion goes into the review, and how the section gets onto its page.
5. **For `mcp-server`**: how the server asks the core for a schema with marks.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No build has a text of the assistant outside the design preview.
- The migration's number is still free on develop.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
