# Part 2: The editor's half

## Goal

However changes meet, every copy ends equal byte for byte.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
3. RT-01.1, RT-01.3 to RT-01.6 and RT-05.1 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. `docs/plans/archive/own-undo/README.md`, Decisions and Handoff.
5. The files the Code section names.

## Known facts

- `editing/history.rs` has `note_other`, `has_others_since` and `other_of`, which tell a later undo whose change it met.
- `editing/random_steps_tests.rs` makes random steps of every operation with printed seeds.
- The document's DBML text is set apart while a batch runs (`apart_from_text`); this task has no text (D3).
- For part 2, `meta.app_version`: on a live document neither a session nor the server writes it, so every copy keeps the document's own. Test it with two sessions of different versions.
- For part 2, the simulation: some of the 1,000 runs start from a document with sample data, checks and enums, since those have derived changes; print the seed and the number of messages of a run that fails, so one run can be repeated alone. Two sessions with the same user id (two tabs) are among the runs.
- For part 2, time: a session with 100 waiting batches takes them back and runs them again for every message. Measure `live.receive` on 2,000 tables too, not only on 500, and write the numbers into Handoff without a limit of your own.
- For part 3, the adviser's answer to part 1's question: the written fields are stored with the batch (`written_fields` in `06-data-model.md`), so `replaced` and `details.user_id` work after a restart too. `WrittenFields` gets a serialized form of its own, which an unknown later field does not break.
- Measurements in CI are steps that go out again before the part ends, as part 1 did.
- Begin with the check runs of `f6b26f9b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/live/` (`live_session.rs`, `live_requests.rs`, `simulation_tests.rs`), `crates/dbtablesketch-core/src/core.rs` (the registry, behind the feature), `crates/dbtablesketch-core/src/session/mod.rs`, `docs/plans/09-core-interface.md`.

1. **`live.start`, `live.receive`, `live.stop`** and the events `live.send` and `live.waiting`, as the document says.
2. **Sending**: `apply`, `undo` and `redo` on a live document run at once and put a batch with its `batch_id`, `base_revision` and `created_ids` among the waiting ones. An undo is sent as `changes.revert`.
3. **Receiving another's batch**: take the waiting ones back, newest first; run it with its ids and `updated_at`; run the waiting ones again. One that fails now leaves the queue with its reason and its undo step. One `changed` event for all of it, with nothing in it when nothing on the canvas changed.
4. **Receiving one's own**: it leaves the queue; when the server's ids or `updated_at` differ, the document takes the server's.
5. **Refused**: the batch is taken back, the later ones run again.
6. **The simulation**: three sessions and one `LiveDocument` as the server, random batches of every operation, undo and redo among them, random delays for each direction, random refusals, a lost connection with the same batch sent twice; 1,000 runs with printed seeds; at the end the four serialized documents are equal byte for byte. Keep it under two minutes in CI.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-01.1 has its Rust test with 1,000 runs.
- Rust tests for RT-01.3, RT-01.4 (`replaced`), RT-01.5 and RT-01.6 between two sessions, named without ticking them: `live-editor` has their screens.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The time of `live.receive` with 100 waiting batches on the 500-table document stands in Handoff.
- Without `live.start` no session does anything it did not do before.
- Tick this part in README Status and rewrite README Handoff.
