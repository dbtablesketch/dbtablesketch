# Part 1: The text follows

## Goal

After each batch of operations the text says what the diagram has, and it is known what that costs.

## Read first

1. This plan's README.
2. D26 in `docs/plans/04-decisions.md` (Code mode, Conflicts).
3. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
4. RT-06.6 and RT-06.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. Decisions and Handoff of `docs/plans/archive/live-server/README.md` (`docs/plans/tasks/live-server/` before its fold).
6. The files the Code section names.

## Known facts

- `LiveDocument` (`live/live_document.rs`) runs a batch; `require_no_text` refuses a document with a text, before and after, but for a `document.replace` alone.
- `CodeReader` (`code_mode/code_reader.rs`, feature `dbml-import`) keeps its last reading. `read` with `writing: Some(CodeWriting { changes, is_first_look, code_relationships })` answers `Written(WrittenCode { edits, .. })`, `DoesNotMatch` or `CannotWrite`; with `known_changes` it takes in what the text has already.
- `text_sync.rs` shows how a session makes a `DiagramChange` of a step: `SchemaChange::of_touched` with the ids touched and `order_hashes` from before. `TextEdit` (`text_edit.rs`) has `apply`, `taken_back`, `then` and `after`.
- The server's core is built without `dbml-import`. Turning it on brings `logos` and `rowan`: the licenses are allowed already, the image has a budget of 19,490,000 bytes and was at 18,903,961 on `c549c9f6`.
- CM-03.6 measures the 2,000-table text (about 1.4 MB) in WebAssembly, at most 300 ms; `examples/large_diagram/` has the diagram, `write_dbml` its text.
- `growth_of` (`editing/growth.rs`) adds up the document's size from changes; `dbml_text` is part of that size.

## Code

Files: `crates/dbtablesketch-core/src/live/live_code.rs` (new, with its tests), `live/live_document.rs`, `live/mod.rs`, `code_mode/mod.rs` (what `live` may use), `crates/dbtablesketch-server/Cargo.toml`, `crates/dbtablesketch-core/examples/live_code_speed.rs` (new), `docs/plans/09-core-interface.md`.

1. **Measure first**, natively and in release mode in CI by a step that is taken out again: on the text of 2,000 tables, opening (the first reading), a typed change inside one table, one that takes the whole text (a table renamed), and following a moved table, a renamed column and an added table; median and slowest of 100, and the memory of the reader beside the document. Write the numbers into Handoff against RT-06.8's 300 ms, RT-01.9's 20 ms a batch and its 10 times in memory. If reading a typed change misses 300 ms, end with `Part 1 blocked` and the numbers.
2. **`LiveCode`** holds a `CodeReader` for one document. `follow(before, after, touched ids)` gives the `TextEdit` that makes the text follow a batch, or none when nothing of the schema changed (a moved table reads nothing).
3. **`LiveDocument` with a reader**: `run_within` on a document with a text runs the operations, lets the text follow, and gives `code_changes` (as `TextChange`s of the text before) in `RunBatch`. When the reader answers `CannotWrite` or fails, decide what holds RT-06.6 and record it. A failure anywhere leaves document, text and reader as they were.
4. **`LiveDocument` without a reader** runs a batch together with its `code_changes` as given, and refuses one on a text that lacks them.
5. **`dbml_text` null stays null**: no reader is made for such a document, and a batch costs what it did.
6. **The first look**: a stored text that does not say what the diagram has is written again as CM-03.7 does, as a part of the first batch, so everybody gets it. A text with errors stays (D4).

## Steps

1. `git pull` on `feat/live-code`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A Rust test runs one command of each kind in CM-04.1 through `LiveDocument` on its fixture with comments: only the changed lines differ, the text reads to the document's schema, and a second copy without a reader ends equal byte for byte.
- The measured numbers stand in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A document without a text is as fast as before (`live_batch_speed`).
- `core.wasm` and `dbml.wasm` have the size they had.
- Tick this part in README Status and rewrite README Handoff.
