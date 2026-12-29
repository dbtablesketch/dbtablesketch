# Part 2: Nothing unseen

## Goal

Whatever a patch can do shows up in the answer, and one short text stands for all of it.

## Read first

1. This plan's README and part 1's Handoff.
2. Planned requests in `docs/plans/09-core-interface.md` (`patch.review`).
3. D30 in `docs/plans/04-decisions.md`, What it can hold, Reading one, and Open.
4. PR-03.4 and PR-03.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `diff` leaves out named schemas, `color`, `font_size` and the whole layout section (`LAYOUT_FIELDS` in `crates/dbtablesketch-core/src/tools/document_diff.rs`), and VH-05's fixtures hold it to that: compare these apart from it.
- The operations are `OPERATION_TYPES` (`crates/dbtablesketch-core/src/operations/operation_types.rs`), and the valid patches in `packages/core-protocol/fixtures/schema-patch/valid/` have at least one of each: PR-03.5's test goes through the list, so that a new operation without a case fails.
- Issues come from `crates/dbtablesketch-core/src/validation/`; the open document's are in the state already.
- The digest must be the same on the server and in the browser: numbers, the order of keys and of the lists, and text with any characters. `serde_json` keeps the order in which a map was filled.
- `first_changes` is for a proposal that was sent some time ago; no browser asks for it before `proposals-panel`.
- Part 1 wrote two generated type files by hand in the generator's format: the CI step "Protocol types match their Rust source" says whether they are right. Its new Rust tests and conformance check have no result yet either.
- `core.wasm` stands at 476,027 bytes after part 1 (478,000 allowed, D9), and the four modules together may have 2,000,000: measure the digest before anything else is added.
- Begin with the check runs of `c31f4939`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/editing/patch_review.rs`, `crates/dbtablesketch-core/src/editing/review_digest.rs` (new), `crates/dbtablesketch-core/src/editing/layout_changes.rs` (new), `Cargo.toml` of the core, the license list, `performance-budgets.json`, `crates/dbtablesketch-core/tests/patch_review_lists.rs` (new), `crates/dbtablesketch-core/tests/patch_review_digest.rs` (new).

1. **`schemas`**: added, changed and removed named schemas.
2. **`layout_changes`**: place, size, color, collapsed and locked state, line shapes and a note's font size, each with its object and the kind of change; what the patch made is no layout change.
3. **`new_issues` and `solved_issues`**, by code and object.
4. **`edited_since`** from `first_changes`, with both values.
5. **`digest`** over `added`, `changed` with its values, `removed` with the whole objects and `schemas`, never of the layout. Measure `core.wasm` and `live-core.wasm` before and after, first (D3).
6. **PR-03.5**: each allowed operation alone finds at least one listed or layout change.
7. **The digest's tests**: the same for the same changes in another order of operations, another for one changed value; the same when somebody else moved a table; golden values that the native and the WebAssembly core both give.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/patch_review_lists.rs` names PR-03.5.
- The budgets of the WebAssembly modules are raised by the rule of their comment, with the numbers in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No list is empty for an operation because its field was forgotten: the test prints what each operation gave.
- Tick this part in README Status and rewrite README Handoff.
