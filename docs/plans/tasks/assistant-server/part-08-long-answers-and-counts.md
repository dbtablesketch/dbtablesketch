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
