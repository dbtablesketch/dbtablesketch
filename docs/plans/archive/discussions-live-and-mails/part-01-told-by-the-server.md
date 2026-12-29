# Part 1: Told by the server

## Goal

A write over REST is on every open connection of the diagram, once, after it is stored.

## Read first

1. This plan's README.
2. RT-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Discussions on the connection, and the table of messages, in `docs/plans/09-core-interface.md`.
4. The files the Code section names.

## Known facts

- `DiscussionRepository` (`crates/dbtablesketch-server/src/features/discussions/repository.rs`) raises the count with each write but does not answer it, and answers a write that was sent again, or that changed nothing, like a new one: the told event needs the count, and nothing when nothing was stored.
- `LiveDiagram` (`crates/dbtablesketch-server/src/features/live/live_diagram.rs`) keeps `receivers` in the state its batches lock; `presence` has people of its own beside it (`present_people.rs`), which knows whose each connection is. `ToldBatch` writes a message once for all.
- Deleting the last message of a thread deletes the thread: that is `thread_deleted`, not `message_deleted`.
- The handlers stop when the browser goes away: storing and telling have to run on to their end, as `LiveService::accept` does with `tokio::spawn`.
- A level that falls to none is a notice to the connection (`open_connections.rs`), which reads the level again; an event that waits behind it must not be written any more.
- The REST answers of a thread and of the list have `last_anchor_name` beside `anchor`, stored by the change that takes the object away: that write raises no count and is told by its batch, so no event is needed for it.
- An account that is deleted, and a diagram that moves, change what the panel shows without raising the count: that stays as it is until the next read.

## Code

Files: `crates/dbtablesketch-server/src/features/discussions/` (`service.rs`, `repository.rs`, `dto.rs`, `told_event.rs` new), `crates/dbtablesketch-server/src/features/live/` (`live_diagram.rs`, `messages.rs`, `connection.rs`, `service.rs`, `upkeep.rs`), `crates/dbtablesketch-server/src/infrastructure/db/` (both databases, `discussion_sql.rs`), `crates/dbtablesketch-server/tests/live_discussions.rs`, `crates/dbtablesketch-server/tests/live_discussions_access.rs` (new), `docs/plans/09-core-interface.md`.

1. **The repository's writes answer** the count they were stored at beside what they answer today, `None` when nothing changed.
2. **`ToldDiscussionEvent`**: the kind, count, thread id, who did it, and `thread` or `message` made by the same functions as the REST answer.
3. **`LiveService::write_discussion(diagram_id, write)`**: takes the lock of the plan's Decisions when somebody is connected, runs the write, tells. The discussion service passes its writes through it.
4. **`joined.discussion_count`**, read after the place is taken.
5. **`discussion_read`** to the same person's other connections after a read mark was moved, also by Mark all as read (then without a thread).
6. **The round of every 30 seconds** compares the count and tells `discussion_count` when another server raised it.
7. **Tests**: each kind against the REST answer, field by field; refused, failed and repeated writes tell nothing; 40 writes at once arrive in order; no email and no team name; reading reaches nobody else; at view everything comes, after none nothing; 100 events leave `revision`, `updated_at` and the kept batches; two `AppState`s.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/live_discussions.rs` and `tests/live_discussions_access.rs` name RT-03.2, RT-03.3 and RT-03.5 to RT-03.8 and pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `live_batch_speed` has not become slower, with the numbers in Handoff.
- Tick this part in README Status and rewrite README Handoff.
