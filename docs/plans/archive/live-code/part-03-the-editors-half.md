# Part 3: The editor's half

## Goal

The editor's core keeps typed code while others change the diagram, and takes back only its own.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
3. `docs/plans/09-core-interface.md`, Code mode (Phase 2).
4. RT-06.1, RT-06.2, RT-06.5 and RT-06.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `live/live_session.rs` keeps the waiting batches and takes them back and runs them again behind another's; `live/live_requests.rs` refuses `dbml.edit`, and `dbml.get` of a kept text, on a live document.
- `code_mode/code_session.rs` moves a step's text edits through undo and redo (`TextEdit::after`), and `text_sync.rs` lets the text follow the diagram with the reader in the import worker, which answers later.
- Text that the local reader changes and the server never hears of would make the copies unequal: on a live document the confirmed batch's `code_changes` count (D3).
- Typed text read against a schema with a waiting operation that the text does not have yet would take that operation back: the reading has to know it.
- An undo is sent as `changes.revert` with changes of the schema; typed code has text edits beside them.
- Six tests that failed on `6bfcf6ff` are mended on `4b8b7491` and have not run again, and CodeQL has not looked again: let the Rust jobs and CodeQL run to their end before your first push.
- In a live session `live.waiting` and the wire have two new fields from part 2, `own_waiting` and `created_objects` (D10, D12): the editor's half has to send both.
- When a batch wrote the whole text again (D5, CM-03.7), nothing says so yet; decide here whether the batch gets a field for it, since RT-06 has the person's comments at stake.
- An editor that is older than the server may write the first text of a diagram otherwise (the writer's version): say in Handoff what this half needs for it; part 5 decides what such an editor gets.
- Begin with the check runs of `4b8b7491`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/live/live_session.rs`, `live/live_requests.rs`, `live/live_code_session.rs` (new, with its tests), `code_mode/code_session.rs`, `code_mode/text_sync.rs`, `editing/history/live_steps.rs`, `docs/plans/09-core-interface.md`.

1. **Sending**: a `dbml.edit` that reads without errors becomes one batch of `code_changes`; one with errors stays here, unsent, and `live.waiting` tells it apart, for RT-06.2.
2. **Receiving**: another's `code_changes` go into the text and as `dbml.edits` to the editor; what was typed here and not sent is moved behind them, also while it has errors (RT-06.5). A `schema_change` runs as recorded changes with one `changed`.
3. **One's own confirmed**: the server's text edits and schema change take the place of what was made here; no event when nothing differs.
4. **Refused with `code_conflict`**: the schema goes back, the text typed stays with the person as unsent code, with the errors.
5. **Without the code open** no reader is asked for anything: test that no `OutsideCodeReading` is made.
6. **Undo of typed code** is a batch that takes back one's own characters and schema changes: decide its form (an operation beside `changes.revert`, or `code_changes` marked as an undo) so that the server judges it on its text, record it in Decisions, and refuse with the reason when the text would have errors. Redo is the same the other way.

## Steps

1. `git pull` on `feat/live-code`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-06.7 has its Rust tests: another typed in the same table since, another typed over it, and an undo that would leave an error.
- Rust tests between two sessions for RT-06.1, RT-06.2 and RT-06.5's core half, named without ticking them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Static mode's code mode tests pass unchanged.
- Without `live.start` no session does anything it did not do before.
- Tick this part in README Status and rewrite README Handoff.
