# Part 1: The live document

## Goal

The core runs a batch so that every copy ends equal, and it is known what an open diagram costs the server.

## Read first

1. This plan's README.
2. D26 in `docs/plans/04-decisions.md`.
3. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
4. RT-01.1, RT-01.4 to RT-01.6 and RT-01.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `run_operations` in `editing/apply.rs` runs a batch, takes the ids of the first run in order (`replay_ids`) and rolls back on a failure, with `details.op_index`. `BatchResult.undo_steps` are the changes as data: kind, id, field, before, after.
- `Core::apply_batch_of` in `core.rs` and `editing/other_batch.rs` run somebody else's batch in a session with history; the server needs neither history nor events.
- Positions in lists are checked by `require_list_position` (`operations/column_operations.rs`) and `require_position` (`table_operations.rs`); past the end is an error today and stays one in `apply`.
- `meta.updated_at` is set when a session writes the document, not by an operation: find where, since a live batch has to set it to the value it is given.
- The server's core is built without `import`, `dbml-import` and `file-exports`; see which operations of `apply` need one of them (`objects.paste`, `dialect.change`).

## Code

Files: `crates/dbtablesketch-core/src/live/` (new: `mod.rs`, `live_document.rs`, `written_fields.rs`, their tests), `operations/operation_context.rs`, `crates/dbtablesketch-core/src/lib.rs`, `crates/dbtablesketch-core/Cargo.toml` (feature `live`), `docs/plans/09-core-interface.md`.

1. **`LiveDocument`**: a `Diagram` with its `revision`. `run(batch)` takes the operations, the sender's `created_ids`, a source of further ids and `updated_at`, and gives what goes on the wire: the ids really used, `updated_at` and the fields written. A failure leaves the document byte for byte as it was, `meta` too.
2. **Positions past the end** mean the end, only in a live batch: a flag in `OperationContext` that the two checks read.
3. **Written fields**: from the changes as data, `(id, field)` for each value set, and the ids that came or went. Layout is marked, since it gives no notice (RT-01.4).
4. **Same moment**: a pure function takes the written fields of a batch and those of the batches after its `base_revision` by others, and gives `replaced`; for a refused batch it finds who deleted or changed the object of the failure.
5. **Measure** on the 2,000-table document: reading it, `run` for moving a table, renaming a column and adding a column (median and worst of 100), writing it, and the memory of an open one beside its JSON size. Do it in CI by a step that is taken out of `ci.yml` again, as `docs/plans/archive/own-undo/README.md` tells, natively and in release mode. Write the numbers into Handoff against RT-01.9's 20 ms and 10 times.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Rust tests run every operation of `apply` through `LiveDocument` on two copies, the second with the first one's ids, and compare the serialized documents.
- The measured numbers stand in Handoff. If one misses RT-01.9, end with `Part 1 blocked` and the numbers.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `apply` in static mode refuses a position past the end as before.
- `core.wasm` has the same size as before.
- Tick this part in README Status and rewrite README Handoff.
