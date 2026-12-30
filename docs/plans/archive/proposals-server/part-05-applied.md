# Part 5: Applied, with its version

## Goal

What a person saw is applied whole, once, and the way back is there.

## Read first

1. This plan's README and part 4's Handoff.
2. PR-04.1, PR-04.2, PR-04.7 and PR-05.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), VH-07 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. D30 in `docs/plans/04-decisions.md`, Applying and Against a newer document.
4. RT-01.4 to RT-01.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), for what a batch is.
5. The files the Code section names.

## Known facts

- `LiveDiagram::store_batch` (`crates/dbtablesketch-server/src/features/live/live_diagram.rs`) takes the document out of the state, runs a batch on it off the runtime's threads, stores it with `append_batch` and tells everybody; `save_document` is the pattern of a change that comes by a route. When another server was faster, everything is done again, the review too, at most `APPEND_TRIES` times.
- `append_batch` (`crates/dbtablesketch-server/src/infrastructure/db/sqlite/batches.rs`, `crates/dbtablesketch-server/src/infrastructure/db/postgres/batches.rs`) is the one transaction. The version's document is the one before the batch: `LiveDocument::to_json()` before it runs, equal byte for byte to what `GET /api/diagrams/{diagram_id}` answers at that revision.
- The body is `{ batch_id, digest }`. The `batch_id` is the tab's (PR-04.4). One that the diagram has already is no second apply: with the proposal applied by it the answer is `proposal_closed`, else 422.
- The title has at most 80 characters, so `Before applying: <title>` fits the 100 of a version's name.
- Undone with Ctrl+Z, reopened and applied again gives a second version; the undo is an ordinary batch.
- A diagram with DBML text: running the batch changes the text as well, and `code_reading` says how much is read. The review's document has no text, so PR-04.2 compares without it.
- Somebody who loses edit between the review and the write gets 403, from the transaction.
- Part 4's tests have only been type-checked, and `cargo clippy` ran before the merge of develop and the fix of the test: a failure of either on `a84d524f` is this part's first commit.
- Nobody has seen part 3's and part 4's tests on PostgreSQL yet: read `server tests (PostgreSQL 15)` as well as `rust tests (SQLite)`, each by its own line, before the first push.
- `ProposalService::decline` and `reopen` read the clock once and judge, write and answer with that moment. An apply does the same: one `now` for the state it judges, the closing it writes and the answer.
- `decline` runs in the request today, so a browser that hangs up can stop it before the write, which is harmless, since the write is one transaction. An apply is told to others after the write, so it has to run to its end in a task of its own, as `send` does.
- Begin with the check runs of `a84d524f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/live/live_diagram.rs`, `crates/dbtablesketch-server/src/features/live/service.rs`, `crates/dbtablesketch-server/src/features/live/repository.rs`, `crates/dbtablesketch-server/src/features/live/sent_batch.rs`, `crates/dbtablesketch-server/src/infrastructure/db/batch_sql.rs`, both `batches.rs`, `crates/dbtablesketch-server/src/features/proposals/applying.rs` (new), `service.rs`, `handlers.rs`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/proposal_applying.rs`, `crates/dbtablesketch-server/tests/proposal_moment.rs` (new).

1. **`NewBatch` with an `applied_proposal`**: the version to tag and the proposal to close. The transaction locks the diagram, then the proposal, and stores all three or nothing.
2. **`LiveService::apply_proposal`**: opens the diagram, makes the review on the open document, compares the digest, runs the stored operations, stores, tells. It runs to its end when the browser hangs up.
3. **The answers**: 200 `{ revision, version_id }`, 409 `review_outdated`, `proposal_does_not_fit` with `op_index`, `no_changes`, `proposal_closed`.
4. **A failure at each of the three** (a port that fails there), on both databases: nothing is stored, the open document is read again, and the next batch works.
5. **Two people at once**, in both orders and on two connections of PostgreSQL: apply and apply, apply and decline.
6. **The version**: bytes, author, a change of somebody else just before; none after a refusal.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-04.1, PR-04.2, PR-04.7, VH-07.1 and VH-07.2 have tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path tells a batch that is not stored, and none leaves a stored one untold.
- Tick this part in README Status and rewrite README Handoff.
