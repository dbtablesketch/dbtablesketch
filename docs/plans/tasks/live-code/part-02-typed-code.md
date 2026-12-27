# Part 2: Typed code

## Goal

Two people who type at the same moment both keep every character, and code that no longer fits changes nothing.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
3. RT-06.3 and RT-06.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `TextEdit::from_changes` checks places in UTF-16 units; `after` gives `None` when both change one place, `after_where_free` drops what meets. Neither is right for two people: no character typed may be dropped in silence.
- `finish_code_reading` and `code_mode/document_change.rs` make a reading into recorded changes: `LayoutChange::following`, `DocumentChange::record`, places for new objects (`new_object_places.rs`), `settle_key_columns`.
- `find_reason` (`live/same_moment.rs`) names who did it from the ids in a failure; errors of a text hold names and places, not ids.
- `keep_known_objects` matches by name and asks `new_id` for new objects. The document says that new objects of typed code take the sender's id for the object of that name.
- Part 1's tests (`live/live_code_tests.rs`) run for the first time on `d57cd22c`. Look at the `wasm` job too: `dbml.wasm` has to be back at the size of `develop` (401,114 bytes gzip on `064315ed` were 149 more).
- Following a canvas change on 2,000 tables takes 0.4 s; that is part 4b, not this one.
- `examples/live_code_speed.rs` measured a typed change of a sticky note for the whole text. Add a table renamed in its block and in its `Ref` lines, which also has to stay within 300 ms; measure it by the way part 1 did, once this part's reading is there.
- Begin with the check runs of `d57cd22c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/live/live_code.rs`, `live/typed_code.rs` (new, with its tests), `live/same_moment.rs`, `code_mode/text_edit.rs`, `docs/plans/09-core-interface.md`.

1. **Moving**: the sender's changes are placed in the text of `base_revision` with their own waiting changes; move them behind the text edits of the batches after it, by others. Two inserts at one place both stay, the earlier one first. Text that somebody typed into a place another deleted stays when it can stand, and what both replaced is decided once, written down in the document and tested; RT-06.4's refusal is the way out, never a dropped character.
2. **Reading**: no errors gives a schema change, places for new objects and the ids; it runs through the change recorder, so `written` fields and `replaced` work as for operations.
3. **`code_conflict`**: errors in the moved text refuse the batch with the errors as `details.diagnostics`, and `details.user_id` and the object's name when a batch after `base_revision` deleted or changed what an error is about.
4. **Code that had errors before it was moved** is refused in the same way, without a `user_id`.
5. **The first code** on a document whose `dbml_text` is null is placed in the writer's text below the syntax comment (`syntax_comment.rs`), which has to be the same on both sides; two people who do this at the same moment both keep what they typed.
6. **On the wire** the batch carries `code_changes` as they were made on the server's text and `schema_change`, with all a copy without a reader needs; serialize it in one type that both sides read.

## Steps

1. `git pull` on `feat/live-code`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-06.3 has its Rust test with random edits in two texts, printed seeds, comments, blank lines and characters outside of ASCII.
- RT-06.4 has Rust tests for its two examples, with who did it.
- A copy without a reader ends equal byte for byte after each.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path drops typed characters without a refusal.
- Tick this part in README Status and rewrite README Handoff.
