# Part 4: Drawings on the server

## Goal

The server keeps what somebody shares in memory while they share it, and tells those who present.

## Read first

1. This plan's README and part 3's Handoff.
2. RT-08 and RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), RT-09.
3. D39 in `docs/plans/04-decisions.md`.
4. RT-04.10 there.
5. Part 3's Handoff.
6. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/live/present_people.rs` is the pattern: a small lock of its own, for each receiver a note of what is new, a bell, and `Drop` for leaving. `outgoing_queue.rs` writes presence when nothing else waits, every 50 ms at most.
- `MOST_PRESENCE_BYTES` in `crates/dbtablesketch-server/src/features/live/connection.rs` closes a presence that is too long with 1009. An honest editor never reaches a bound of drawings by itself, but a person can draw too much: that is answered with a message, and the connection stays (RT-09.7).
- A level that is taken away reaches `set_access` in `connection.rs`, and none ends the connection there.
- Numbers on the wire are JSON, so never NaN; a width below 0 and an unknown color or tool are refused. A text is passed on as text.
- Several servers on one database do not share presence today (`docs/plans/09-core-interface.md`): drawings are the same, and the doc says so.
- Work locally: nothing is pushed (README, Local only for now). One `cargo` command at a time, `cargo clean` at the end: another session works beside this one on a laptop of 8 GB.
- `feat/profile-photo` is merged in since part 3 (`3fe65ecd`), so the live messages have `avatar_id` too; `cargo fmt --check` and the web typecheck passed after it, `cargo check` has not run on it: run `cargo check --tests -p dbtablesketch-server` once, near the end of the part.
- The Move tool (CV-20.12) moves a finished stroke: D4 has a step for it, move one by x and y.
- No test of parts 1 to 3 has run.

## Code

Files: `crates/dbtablesketch-server/src/features/live/shared_drawings.rs` (new), `messages.rs`, `connection.rs`, `outgoing_queue.rs`, `live_diagram.rs`, `packages/core-protocol/src/live.ts`, `crates/dbtablesketch-server/tests/live_drawings.rs` (new), `docs/plans/09-core-interface.md`.

1. **From the editor** `drawing` with `steps` (D4). Bounds as constants, first values: 500 strokes, 5,000 points in one, 2,000 characters in a text, 512 KiB for a person, 64 KiB for a message, 20 messages a second. Beyond one: `drawing_refused` with a code, and what was shared before stays.
2. **To the editor** `drawings`: for each sharer the steps since it was last told, or everything for whoever has just begun to present. Points are added from the number the receiver has.
3. **`SharedDrawings`** with the notes for each receiver; the laser is the newest place alone.
4. **The end**: the toggle, `is_presenting` false, a level of none and a closed connection take all of a person's drawings away.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The server's half of RT-09.2, RT-09.3, RT-09.6 and RT-09.7 has Rust tests that name them, with a receiver that reads slowly and one that does not present.
- A test reads the tables, the log, `revision` and `updated_at` after drawing (RT-09.6).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Memory for the largest allowed drawing of 5 people is in Handoff as a number.
- Tick this part in README Status and rewrite README Handoff.
