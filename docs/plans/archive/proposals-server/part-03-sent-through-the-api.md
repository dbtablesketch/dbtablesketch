# Part 3: Sent and read through /v1

## Goal

A program sends a change and follows what became of it.

## Read first

1. This plan's README and part 2's Handoff.
2. AP-07, AP-10.1 and AP-10.5 to AP-10.7 in `docs/plans/acceptance/06-ai-api.md`.
3. Rows T5 and T6 in D24, `docs/plans/04-decisions.md`.
4. PR-01.4 and PR-06.1 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- A diagram outside the token's place, one with the level none and an unknown one answer one 404 body; with view it is 403 `forbidden`, with a `read` token 403 `insufficient_scope` before the diagram is looked at.
- `find_in_place` (`crates/dbtablesketch-server/src/features/diagrams/service.rs`) finds a diagram in the token's place; for T6 the proposal is found first and its diagram then judged the same way, with one 404 body for all.
- The level is judged again in the transaction that stores the proposal, since running the patch takes time.
- `json_unless_held` (`crates/dbtablesketch-server/src/features/api/reference.rs`) makes the tag from the answer's text, so a decision and the expiry change it by themselves.
- The keys of `api-creating` (`crates/dbtablesketch-server/src/features/api/idempotency.rs`): the same key for another route is `idempotency_key_reused`, so what the row compares has to hold the route too.
- An error's codes are an `enum` in the description, and `scripts/ci/openapi-codes-met.ts` wants each met by a test. `example_path` needs a value for `{proposal_id}`.
- Push nothing until the jobs `rust (ubuntu-latest)` and `server tests (PostgreSQL 15)` on the commit named below have ended: the tests of parts 1 and 2 on SQLite run there to their end for the first time, if line tables alone leave the disk enough room. If the disk is full again, look at its annotation (`gh api repos/shibbirweb/dbtablesketch/check-runs/<id>/annotations`) and free room in the job.
- A patch must not grow without a bound while it is tried. `table.duplicate` copies the sample rows, so a small patch can make a document of many gigabytes in memory before anybody looks at its size, through `try_patch` and through `POST /v1/diagrams`, which is on `develop` already. Bound it before the memory is used, for both ways in one place (in the core's review and apply of a sent patch, or in the check before it: the size a duplicate adds can be counted from the document), with a Rust test that a patch of many copies of a table with many rows is refused quickly with `schema_too_large`. Live batches of the editor keep their own rule, which is not this part's.
- A tried document over `max_diagram_bytes` is refused at sending with `diagram_too_large`, as live batches are: such a proposal could never be applied.
- `assistant-server` (#1366) runs beside this part, in `features/assistant/`: leave that folder alone.
- Begin with the check runs of `c2ae40dc`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/proposals/service.rs`, `crates/dbtablesketch-server/src/features/api/proposals.rs` (new), `route_rules.rs`, `routes.rs`, `idempotency.rs`, `dto.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_proposals.rs`, `crates/dbtablesketch-server/tests/v1_proposal_reading.rs` (new), `crates/dbtablesketch-server/tests/v1_entity_tags.rs`, `crates/dbtablesketch-server/tests/v1_idempotency.rs`.

1. **The service** `send`: title and message checked, the patch tried on the newest document with every batch in it, stored for the token's person with `sent_through` `api`.
2. **The routes** with rows T5 and T6, 201 with `Location` of `/v1/proposals/<id>`.
3. **The answer** of AP-07.4 in every state; `url` is `/d/<id>?proposal=<id>` made as AP-03.2 says, with both ids encoded.
4. **The bounds**: the import's places, `busy`, the sizes, the deep patch, on this route too.
5. **The key**: the same proposal again, and a key of a diagram.
6. **The tag** before and after a decline and across the expiry.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-07.1 to AP-07.5, PR-01.4 and AP-10.1 have tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every refusal compares the number of proposals before and after.
- Tick this part in README Status and rewrite README Handoff.
