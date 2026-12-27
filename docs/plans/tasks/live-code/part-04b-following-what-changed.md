# Part 4b: Following only what changed

## Goal

People who draw on a large diagram with code do not wait for its text.

## Read first

1. This plan's README and part 4's Handoff.
2. RT-01.9 and RT-06.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. CM-04.1 and CM-04.3 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- Measured in part 1 on 2,000 tables (1.44 MB of text): renaming a column 411 ms, a table 408 ms, adding a table 419 ms, against 20 ms. A copy without a reader needs 0.3 to 4.6 ms for the same batches.
- `follow_schema` (`dbml/edits/mod.rs`) edits the objects and then reads the whole text again to see that it says the diagram: `parse`, `map_to_schema`, `diagnose`, `keep_known_objects` and `differing_ids`, all of them over everything. `CodeReader::write` reads the whole text before that too.
- Keeping the tree between batches saved only about 65 ms and took 25 MB: reading less is what helps, not keeping more.
- `KnownText` (`dbml/reread.rs`) reads an edit inside one table alone, in 0.2 ms: it knows where the blocks stand, and gives nothing when more could depend on the edit. `reread_tests.rs` compares it with a reading of the whole text.
- `SchemaChange` names the objects a batch touched. A renamed table or column stands in other blocks too: `Ref` lines, `TableGroup`, inline `ref` settings, indexes, `records`.

## Code

Files: `crates/dbtablesketch-core/src/dbml/edits/` (`follow_blocks.rs` new, `mod.rs`), `dbml/reread.rs`, `code_mode/code_reader.rs`, `live/live_code.rs`, `live/code_simulation_tests.rs`, `examples/live_code_speed.rs`, `docs/plans/tasks/live-code/README.md`.

1. **Which blocks**: from a `SchemaChange` and an index of which block says and which names each object, the blocks that a change concerns. The index is kept up to date with each edit and is dropped with what `LiveCode` keeps.
2. **Edit and check them alone**: the edits of `edit_objects` for these blocks, then only they are read again and compared with the diagram.
3. **The way out**: whatever is not sure (a mistake, two objects of one name, `records` at the top, a change of dialect, many objects at once) takes the whole reading as now. Both ways give the same bytes.
4. **The oracle**: in tests a batch goes both ways, and text, schema and diagnostics have to be equal; every seed of part 4's simulation does so, and each command of CM-04.1.
5. **Measure** as part 1 did, with a table that 50 relationships name as well, and say in Handoff which kinds of batch still take the whole reading and how long that is.
6. Static mode may use it when `dbml.wasm` stays within its budget; if it does not, it stays behind the feature `live`.

## Steps

1. `git pull` on `feat/live-code`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A column renamed, a table renamed, and a table added on 2,000 tables with code each take at most 20 ms at the median on CI's runner. If one does not, end with `Part 4b blocked` and the numbers.
- The simulation runs every batch both ways and finds no difference.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No kind of batch takes the short way without a test that compares it with the long one.
- Tick this part in README Status and rewrite README Handoff.
