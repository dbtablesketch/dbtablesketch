# Part 8: Long answers, limits and numbers

## Goal

A schema of 200 tables arrives whole, and an admin knows what it cost.

## Read first

1. This plan's README and part 7's Handoff.
2. AI-03.4 to AI-03.6, AI-11.6 and AI-11.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- A cut-off answer ends in the middle of a tool call: that part is dropped, and the parts before it stay. Continue is a new question with the parts so far.
- A message that failed before any text does not count, so it is counted when the first text or part is there, once.
- Rows older than 30 days go with the daily clean-up (`crates/dbtablesketch-server/src/features/audit/daily_clean_up.rs`, `api_tokens/daily_clean_up.rs` are the pattern).
- Two answers of one person cannot run at once, so the count needs no lock of its own on one server; two servers on one PostgreSQL do.
- Push nothing until the jobs `rust (ubuntu-latest)` and `server tests (PostgreSQL 15)` on the commit named below have ended. GitHub's queue is long today, so write the whole part first and look at the jobs then.
- #1385 changes the names of the CI jobs (part 7's facts); when it has merged, bring `develop` in before your push. The license becomes Apache-2.0 (D38 in `docs/plans/04-decisions.md`, #1389): no code from a GPL or AGPL project, and no such dependency.
- Seen in the review of part 7: when the browser goes away during `AnsweringService::prepare`, the `AnswerPlace` is dropped while the blocking thread still reads the diagram, so somebody who asks and hangs up again and again runs many of them at once. Move the place into the blocking work and give it back with its result, as D37 does for the import place, with a test.
- The daily limit is judged before the place is taken and counted once, with the first thing shown. Two servers on one PostgreSQL must not both take the last message: count and judge in one statement or transaction.
- Parts that come back with Continue count for the 500 tables and the 10 MB again, and are bounded before they are run.
- Begin with the check runs of `b6abc220`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/usage.rs`, `crates/dbtablesketch-server/src/features/assistant/daily_clean_up.rs` (new), `answering.rs`, `suggestion.rs`, `handlers.rs`, both database adapters, the section of part 4, `crates/dbtablesketch-server/tests/assistant_long_answers.rs`, `crates/dbtablesketch-server/tests/assistant_usage.rs` (new).

1. **200 tables in 10 parts**, each once, with the counts between.
2. **The fixture cut** at every 1,000th character, for both kinds.
3. **Continue** with parts that came back from the browser: they are run again and trusted in nothing.
4. **The daily limit**, midnight UTC, 429 `assistant_limit_reached` with `Retry-After`.
5. **The numbers** for the admin, not by person, in the route and in the section.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-11.8 has tests that name it on both databases; AI-03.4 to AI-03.6 and AI-11.6 have their Rust half.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The cut-off test reads each prefix through the real adapter.
- Tick this part in README Status and rewrite README Handoff.
