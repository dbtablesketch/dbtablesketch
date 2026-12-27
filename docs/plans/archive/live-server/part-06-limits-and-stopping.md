# Part 6: Limits and stopping

## Goal

One bad connection never costs the others anything, and a stop loses nothing.

## Read first

1. This plan's README and part 5's Handoff.
2. RT-04.8 and RT-04.10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SV-01.9 and SV-05.8 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `lib.rs` serves with a grace period of 8 seconds after the signal; an open WebSocket is no request in flight that ends by itself.
- `max_diagram_bytes` in `AppState` is `DBTABLESKETCH_MAX_DIAGRAM_BYTES`; a `PUT` over it is refused today with `diagram_too_large`.
- `tests/binary.rs` starts the real binary and sends it signals.
- From part 3: `write_document` deletes old batches of its own diagram only, so the last ones of a diagram that nobody edits again stay for good. Add a sweep over all diagrams (those older than 24 hours that are in the stored document, at the start and once a day through the port `Timer`, in small steps), with a test on both databases.
- Read the image's size on part 5's commit (`docker image` job) and write it into Handoff beside the one before, 18,761,404 bytes gzip of 19,490,000.
- `audit-log` part 4 runs `cargo` in its own worktree at the same time: look with `pgrep -x cargo` first.
- Begin with the check runs of `c549c9f6`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/live/` (`connection.rs`, `outgoing_queue.rs`, `live_diagram.rs`), `crates/dbtablesketch-server/src/lib.rs`, `crates/dbtablesketch-server/tests/live_limits.rs`, `binary.rs`.

1. **The queue of each connection** counts messages and bytes: over 1,000 or 16 MiB it closes with 4408, and nobody waits for it. A batch is one shared text for all receivers, not a copy for each.
2. **Size of a batch**: the socket takes no message over the limit and a small margin for its envelope; a batch over it, or one that would make the document larger, is refused with `diagram_too_large`. Find a way to know the document's size that does not write the whole of it for each batch, and record it in Decisions.
3. **`presence`** over 16 KiB closes with 1009, a smaller one is dropped (D5).
4. **Limits on connections**: decide how many one person may have open to one diagram and in all, high enough for nobody to meet them, and what a further one gets; record it.
5. **Stopping**: on the signal no batch is taken any more, waiting ones are answered, documents are written, every connection closes with 1001, within the grace period.
6. **SIGKILL** during a run of batches with the real binary: after the start every confirmed batch is in the document, once.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-04.10 has its Rust tests.
- The binary test for RT-04.8's server half passes on SQLite; it is not ticked here.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A receiver that never reads makes no other wait longer than before (a test measures order, not time).
- Tick this part in README Status and rewrite README Handoff.
