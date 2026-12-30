# Part 7: One question, from the browser and back

## Goal

A person's question is answered while it is written, and the server stays as quick as before.

## Read first

1. This plan's README and part 6's Handoff.
2. AI-01.4 to AI-01.6, AI-11.4, AI-11.5 and AI-11.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. Row A3 of D24.
4. The files the Code section names.

## Known facts

- `ROUTE_RULES` (`crates/dbtablesketch-server/src/features/access/route_rules.rs`) and `tests/diagram_route_levels.rs` take the route along. Off, it answers 404 after the session is known, and before a level is told.
- `crates/dbtablesketch-server/src/features/live/open_connections.rs` ends connections when the server stops, within SV-01.9's 10 seconds; an answer that is open has to end the same way.
- The level can end while an answer runs: it is asked again before each request to the provider.
- When the browser goes away the provider's request is dropped too: its answer costs money.
- The clock of the tests is a fake one; tokio's own time is another.
- Push nothing until the jobs `rust (ubuntu-latest)`, `server tests (PostgreSQL 15)` and `js` on the commit named below have ended: the SQLite tests of parts 1 to 6 run there to their end for the first time, if line tables alone leave the disk enough room. If the disk is full again, do not work on it: #1385 gives the tests a job of their own.
- #1385 (`chore/split-rust-ci`) changes the CI jobs: the Rust tests run in `rust tests (SQLite)`, and `server e2e` becomes `server e2e build` with `server e2e (1/5)` to `(5/5)`. When it has merged, bring `develop` in before your push (`git merge origin/develop -m "chore:[#191] merge develop into feat/assistant-server"`); from then on these are the names to look for.
- `table.duplicate` copies sample rows, so a small patch can make a huge document in the review, before `suggest_changes` counts tables or bytes. `proposals-server` part 3 bounds it in one place for every sent patch. Make no bound of your own here; name it in Handoff for the merge, so that a test proves it for a suggestion too.
- An answer that is open holds memory for its diagram (`AskedDiagram`, the document and the document with the parts): one answer at a time for a person and the bound of answers for the whole server (`assistant_answering`, `busy`) are judged before the document is read.
- Begin with the check runs of `a409f732`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/assistant/answering.rs`, `crates/dbtablesketch-server/src/features/assistant/answer_events.rs`, `crates/dbtablesketch-server/src/features/assistant/open_answers.rs` (new), `handlers.rs`, `routes.rs`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/assistant_answers.rs`, `crates/dbtablesketch-server/tests/assistant_bounds.rs` (new).

1. **The loop**: ask, read, run the tools, ask again; at most 20 requests and 10 minutes.
2. **The events** to the browser: text, a part with its counts, findings, a layout card, left out with its reason, cut off, failed with its code, ended with what is left for today. Described in `docs/plans/09-core-interface.md`'s way in a file of its own.
3. **The refusals** before anything is sent: rights, off, `provider_changed`, `assistant_answering`, `busy`, too long.
4. **`assistant_busy`** tried once more by itself while nothing was shown.
5. **Times**: connect, silence, whole, the sign of life; health within a second meanwhile; the server stops with an answer open.

## Steps

1. `git pull` on `feat/assistant-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-11.5 and AI-11.7 have tests that name them; the server's half of AI-01.4 to AI-01.6 and AI-11.4 has its tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A refusal sends the provider nothing: the fake one counts.
- Tick this part in README Status and rewrite README Handoff.
