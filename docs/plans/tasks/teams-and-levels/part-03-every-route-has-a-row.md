# Part 3: Every route has a row

## Goal

A new diagram route without a rule makes the tests fail.

## Read first

1. This plan's README and part 2's Handoff.
2. D24 in `docs/plans/04-decisions.md` (rows A1 to A5, C1, C2).
3. TM-03.1 and TM-03.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- axum's `Router` does not list its routes, so the table has to be ours and the router has to be built from it.
- From part 2: its server tests had not run on PostgreSQL, so `tests/diagram_levels.rs` and the row locks are read in `server tests (PostgreSQL 15)` first; the end-to-end tests had not run on the new `access` field either.
- No tests run on the laptop (owner, 2026-12-27), so "shown once by hand" in Done when is done by a commit to the branch that CI fails on, or better by a small test that builds the table without one row and expects the failure.
- Begin with the check runs of the branch's newest commit (the handover after `b50dff27`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/access/route_rules.rs`, the `routes.rs` of every feature with a diagram path, `crates/dbtablesketch-server/tests/diagram_route_levels.rs`.

1. **A table** of method, path and row; the routers of diagram paths are built from it, so a route cannot exist outside it.
2. **The test** sends each request with each of the five levels, as the instance admin without a part in it and as a signed-in stranger of a public diagram; it compares status, code and body, and the whole database before and after a refusal.
3. **The 404** is compared byte for byte with the one for an unknown id.
4. **Leave room** for later rows: discussions, the live connection, embed tokens, the audit log's kinds.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A route added without a row fails the test (shown once by hand, written in Handoff).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Requests of rows whose feature comes later are not faked.
- Tick this part in README Status and rewrite README Handoff.
