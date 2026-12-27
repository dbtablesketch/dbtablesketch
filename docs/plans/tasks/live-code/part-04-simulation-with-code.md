# Part 4: The simulation with code

## Goal

However code and canvas changes meet, text and schema agree and every copy is equal.

## Read first

1. This plan's README and part 3's Handoff.
2. RT-01.1, RT-06.3 and RT-06.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `live/simulation_tests.rs` has four tests of 250 runs, 34 to 38 s each on CI; `LIVE_RUN_SEED=<seed>` runs one alone. `live/simulated_network.rs` has the editors and the smallest server.
- `dbml/edits/every_operation_tests.rs` has a fixture with comments for every operation, `dbml/round_trip_tests.rs` others.
- Reading whole texts makes a run slower: use small documents, and split into tests that run beside each other.
- From the adviser's reading of part 2, to mend first in `live/moved_code.rs`: `move_code` keeps the places of text that was left alone (`left_alone`) with `place_behind`, which holds only while no later batch takes such a place away. When a later batch deletes across the end (or the start) of a kept span, that change is not counted, the span is wrong, and `stands_alone` looks at the wrong units: code could be refused for nothing or accepted run together. Cut the span to what is left of it, and add a test with three batches (one that deletes around the typed line, one that deletes across its end, then the typed code).
- Let the simulation also type a deletion inside text that the same person's waiting canvas change wrote, with a server edit that differs from the editor's (`taken_back` in `edits_between`): the deletion is dropped there and the server's text stands. Nothing typed is lost, but every copy still has to end equal.
- Begin with the check runs of `f6a74ad7`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/live/code_simulation_tests.rs` (new), `live/simulated_network.rs`, `live/simulation_tests.rs`, and what the runs find.

1. **`Server`** of the simulated network runs batches as the real one, with a reader, and hands out `code_changes` and `schema_change`.
2. **Editors** of three kinds: code open, code closed, and one that types; random edits of names, types, comments, blank lines, new and deleted blocks, some with errors for a while; undo and redo of typed code; lost connections with a batch sent twice; random refusals.
3. **After each accepted batch** the server's text reads without errors to its schema, compared as `differing_ids` does.
4. **At the end** the documents of all, texts too, are equal byte for byte, and a copy that ran only the stored batches without a reader is equal as well.
5. **Null stays null** in runs where nobody types.
6. Fix what the runs find, each with a small test of its own that shows it.

## Steps

1. `git pull` on `feat/live-code`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-06.6 has its Rust test, 1,000 runs with printed seeds in all, and the job stays under two minutes longer than before.
- RT-06.3's test runs with three people as well.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No seed is left out.
- Tick this part in README Status and rewrite README Handoff.
