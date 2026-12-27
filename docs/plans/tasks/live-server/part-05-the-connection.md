# Part 5: The connection

## Goal

Whoever may open a diagram can connect to it and gets every change after the one they have.

## Read first

1. This plan's README and part 4's Handoff.
2. RT-04.1, RT-04.2, RT-04.5 and RT-04.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
4. D26 in `docs/plans/04-decisions.md` (Connection).
5. The files the Code section names.

## Known facts

- `axum` is used without its `ws` feature; it brings `tokio-tungstenite`, whose license and features are to be checked by the allow list of `scripts/ci/crate-licenses.ts`. The tests need a client: the same crate, as a development dependency at the version of `Cargo.lock`.
- `features/auth/guards.rs` finds a cross-origin request (`is_cross_origin`) for writes only, and lets a missing `Origin` through; here a missing one is refused.
- A route below a diagram needs its line in `ROUTE_RULES`, its example request in `tests/diagram_route_levels.rs` and its line in `tests/guards.rs`. The guest test of `people-and-guests` takes its routes from the table too.
- The session's `last seen` and expiry are read by `CurrentUser`; a socket outlives them.
- No test of parts 3 and 4 has run to an end on SQLite or Windows yet, since each push cancelled the run before. Let the `rust` jobs of the commit you start from finish before your first push, and write in the meantime.
- `audit-log` part 3 runs `cargo` in its own worktree at the same time: look with `pgrep -x cargo` first.
- Begin with the check runs of `2fbe9b30`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/live/` (`routes.rs`, `handlers.rs`, `messages.rs`, `connection.rs`), `crates/dbtablesketch-server/Cargo.toml`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/src/features/auth/guards.rs`, `crates/dbtablesketch-server/tests/live_connection.rs`, `tests/common/live_client.rs`.

1. **The handshake** in this order: 401, 403 `cross_origin`, 404, 426, 101; the 404 is byte for byte the one of an unknown id.
2. **`messages.rs`**: each message as a type, read strictly; one that cannot be read closes the connection with 1008 and says nothing of its content in the log.
3. **`join`**: answers `joined` (`people` is empty until `presence`), then the missing batches in order with none twice and none missing while others go on; or `reload_needed`.
4. **`batch`** goes to `LiveDiagram`; the answer goes to everybody, the sender too, or `refused` to the sender alone. Below edit it is `forbidden`, stores nothing and reaches nobody.
5. **Ping** every 20 seconds; two without an answer drop the connection.
6. **Every 30 seconds** the session and the level are asked again (D4): 4401, 4404, or `access` with the new level.
7. **The test client** joins, sends and collects, for this and the later parts.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-04.1 has its Rust test, with the route in the table of TM-03.1's test.
- Rust tests: two people get each other's batches; a third who joins in the middle of 100 batches has them all once; a viewer's batch is refused (RT-04.2, not ticked here).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No message holds an email or a team's name.
- The size of the release binary and of the image, before and after, stands in Handoff.
- Tick this part in README Status and rewrite README Handoff.
