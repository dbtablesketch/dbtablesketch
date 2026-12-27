# Part 1: Changes as data

## Goal

Every change an operation makes is recorded as data, and undo does exactly what it did.

## Read first

1. This plan's README.
2. RT-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Live editing in `docs/plans/09-core-interface.md` (the bullet Undo) and Undo is one's own in D26 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/editing/change_recorder.rs` has five methods (`replace`, `insert_at`, `remove_at`, `set_entry`, `remove_entry`), each with a `locate` closure; 86 call sites outside the tests (`replace` 33, `insert_at` 21, `remove_at` 14, `set_entry` 12, `remove_entry` 6) in `operations/` and `dialect_conversion/change_dialect.rs`; `import/convert_import.rs` uses the recorder too.
- `crates/dbtablesketch-core/src/code_mode/document_change.rs` and `schema_change.rs` already hold a step of code mode as data that turns itself around when applied: read them before designing a second one.
- Undo runs the steps newest first; redo replays the operations with the ids of the first run (`editing/apply.rs`).

## Code

Files: `crates/dbtablesketch-core/src/editing/change_recorder.rs`, `history.rs`, `apply.rs`, every call site; `crates/dbtablesketch-core/examples/undo_speed.rs` (pattern: `dbml_speed.rs`).

1. **Measure first**, before any change: deleting all 2,000 tables of the generated diagram, its undo and its redo, release build, median of 20, as a step of the Ubuntu `rust` job in CI, never on the laptop; write the numbers into Handoff. RT-05.7 compares with them.
2. **A place instead of a closure**: an enum of what can change (an object of a list by its id, a part of a table by the table's id and its own, a field of the document, a layout entry by kind and id).
3. **The position is a hint**: keep the id and the position. Undo looks at the position first and searches the list only when another id is there, so undoing 2,000 deletes does not search 2,000 lists.
4. **A change**: place, before, after. Whole objects stay typed (`Table`, `Column`), not JSON: 2,000 tables as JSON values cost memory and time.
5. **Rollback** of a failed batch runs on the same data.

## Steps

1. `git pull` on `feat/own-undo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- No `UndoStep` closure is left, and every history test passes unchanged.
- The numbers before and after are in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `core.wasm` was built and its size is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
