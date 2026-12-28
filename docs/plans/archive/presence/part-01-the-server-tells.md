# Part 1: The server tells who is here

## Goal

Every connection to a diagram knows the others and what they do, and nothing of that stays.

## Read first

1. This plan's README.
2. D26 in `docs/plans/04-decisions.md`, Presence and What goes over the wire.
3. RT-02 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. Live editing in `docs/plans/09-core-interface.md`, the tables of messages.
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/live/connection.rs` closes over 16 KiB with 1009 and drops the rest of `EditorMessage::Presence`; `PresenceMessage` in `messages.rs` reads names only and has to read values now, with bounds (finite numbers, at most 1,000 ids that are ids).
- `crates/dbtablesketch-server/src/features/live/open_diagrams.rs` has one `LiveDiagram` for each open diagram, whose state is behind an async lock that a batch holds while the database writes. Presence must not wait for that lock: give it a small one of its own.
- `crates/dbtablesketch-server/src/features/live/outgoing_queue.rs` holds text for a connection and closes one that is too slow (4408).
- A second `join` on one connection is allowed; the old seat ends with it.
- Whether somebody is a guest is worked out in `crates/dbtablesketch-server/src/features/access/grants/access_list.rs` (no owner, no role in the team).
- A closed tab ends the connection at once; a lost network ends it after two unanswered pings, 40 to 60 seconds.
- `packages/core-protocol/fixtures/live-messages.json` is read by a test on each side.

## Code

Files: `crates/dbtablesketch-server/src/features/live/present_people.rs` (new), `crates/dbtablesketch-server/src/features/live/messages.rs`, `connection.rs`, `open_diagrams.rs`, `outgoing_queue.rs`, `service.rs`, `packages/core-protocol/src/live.ts`, `packages/core-protocol/fixtures/live-messages.json`, `crates/dbtablesketch-server/tests/live_presence.rs` (new), `docs/plans/09-core-interface.md`.

1. **`PresentPeople`** of a diagram: who is connected, in the order of joining, each with `connection_id`, `user_id`, `name`, `access`, `is_guest` and the last `cursor`, `selection`, `code_selection` and `view` with the `code_revision` it was made at. A place in it is given back when it is dropped.
2. **What is new for one connection**: a set of connection ids that changed and of those that left, joined with what still waits; written when 50 ms have passed since the last one. Never one's own.
3. **`joined.people`** and what follows it leave nobody out and tell nobody twice: take the place and the list in one step.
4. **A new level** (`access`) changes the entry for the others; a connection that ends for a lost level is gone at once.
5. **More than 10 a second** from one editor are taken with the last one winning, not refused; a flood costs only the reading.
6. **Tests** with the clock the other live tests move: three people and a guest join, move and leave; every message any of them receives is searched for each email and team name; a slow reader gets the newest place and every batch; 20 people who all move cost each at most 20 messages a second; after it no table and no captured log line has a position.

## Steps

1. `git pull` on `feat/presence`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/live_presence.rs` names RT-02.6, RT-02.7 and RT-02.8 and covers both databases where one is asked.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No `await` on the diagram's state for a position.
- The document's text says what the server does now.
- Tick this part in README Status and rewrite README Handoff.
