# Part 4: One order for each diagram

## Goal

Each diagram has one order of changes, whoever sends them and wherever they arrive.

## Read first

1. This plan's README and part 3's Handoff.
2. RT-04.7 to RT-04.9 and RT-01.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D26 in `docs/plans/04-decisions.md` (The order, Connection).
4. The files the Code section names.

## Known facts

- `AppState` holds what all requests share; `features/access/` answers a person's level, and a write judges it again in its transaction (`LevelCheck`).
- SQLite has one writer; PostgreSQL locks the diagram's row (`postgres.rs`). The lock order is in the Handoff of `docs/plans/archive/teams-and-levels/README.md`.
- A batch that lost the race for a revision has to run again on the newer document, with the ids it had.
- The document is in the row that every batch updates. SQLite rewrites a row whose length changed with all its overflow pages, so a batch on a 2,000-table diagram (5.9 MB) may write megabytes into the write-ahead log; `updated_at` changes its length when its zeros are dropped. Measure `append_batch` early on both databases, time and bytes of the log, in CI by a step that is taken out again. If it costs more than a small part of RT-01.9's 20 ms, or megabytes for each batch, move the document into a table of its own in migration 0014, which is not on `develop` yet: part 3 left one place that reads it (`read_diagram`) and two that write it. Record the choice in Decisions.
- Begin with the check runs of `11f34f11`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/live/` (`open_diagrams.rs`, `live_diagram.rs`, `service.rs`), `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/tests/live_order.rs`.

1. **`OpenDiagrams`**: one entry for each diagram in use, opened once however many ask at the same moment, dropped when nobody uses it and its document is written.
2. **`LiveDiagram`** takes one batch after the other: known `batch_id`, level, run, append, then tell. When the append says that another revision came first, read the missing batches, run them and try again; after five tries the batch is refused and can be sent again.
3. **Nobody is told before it is stored**, and a failure to store leaves the open document as the database has it: take the batch back or open it again.
4. **Writing the document** 10 seconds after the first change that is not in it, when the last user leaves, and when the server stops. What is not written is no loss, only a longer read.
5. **Every 30 seconds** an open diagram asks for revisions made elsewhere, and passes them on.
6. **Refusals** as `refused` with the core's code and message, and `details.user_id` where somebody else's change is the reason.
7. **RT-04.8's first half** as a test: drop everything in memory between batches and open again.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-04.7 has its Rust test: the answer is lost between storing and telling, and the batch is sent again.
- RT-04.9 has its Rust test with two `AppState`s on one database, on SQLite and PostgreSQL, 200 batches from both sides: each revision once, both documents equal.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No lock is held while a document is read, run or written, but the diagram's own.
- The time of one batch on 2,000 tables through the service stands in Handoff (RT-01.9: at most 20 ms).
- Tick this part in README Status and rewrite README Handoff.
