# Part 4: Bounds that keep the server up

## Goal

Ten large imports at once, or one evil one, and everybody else notices nothing.

## Read first

1. This plan's README and part 3's Handoff.
2. AP-10.5 to AP-10.7 and AP-06.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/live/code_readings.rs` has places for work that takes a processor, waited for without a thread: the same idea with half as many places as cores, and at least one.
- The 30 seconds count the waiting, not the import. The clock of the tests is a fake one, and tokio's own time is another.
- `crates/dbtablesketch-server/tests/binary.rs` starts the binary and has the flake `Address already in use`: take a port the system gives.
- A body is read whole before anything else, so ten bodies of 64 MiB are in memory at once: say in Handoff what that comes to, and whether a place should be taken before the body is read.
- #1339 (webmcp) is merged into develop (`90bc0025`), and #1350, which leaves the Windows tests to the stable release, may be by the time you push: merge develop with your first push, and look at `openapi/v1.json`, `CHANGELOG.md` and `server-tests-on-both-databases.ts` for both sides.
- `document` has no import limit of its own: the body's limit holds for it (AP-10.5 names `ddl`, `dbml` and `patch` alone).
- Begin with the check runs of `64fa40a4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/diagram_making/import_places.rs` (new), `crates/dbtablesketch-server/src/features/api/creating.rs`, `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_creating_bounds.rs`, `crates/dbtablesketch-server/tests/v1_deep_bodies.rs` (new).

1. **413 `schema_too_large`** before anything is parsed, and `diagram_too_large` for the body.
2. **The places**, 503 `busy` with `Retry-After` after 30 seconds, nothing stored.
3. **Health** within a second while ten imports of the 1 MB fixture wait.
4. **The client hangs up**: the diagram is there once.
5. **The binary** gets the four deep inputs one after another and answers the next request with the same process id.

## Steps

1. `git pull` on `feat/api-creating`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The two new test files name AP-10.5 to AP-10.7 and AP-06.7.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No test waits 30 real seconds.
- Tick this part in README Status and rewrite README Handoff.
