# Part 1: Where proposals are kept

## Goal

A proposal can be stored, read, closed, reopened and deleted, and two decisions at one moment come one after the other.

## Read first

1. This plan's README.
2. PR-01.4, PR-04.5 to PR-04.7 and PR-06 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Proposals in `docs/plans/06-data-model.md`.
4. D30 in `docs/plans/04-decisions.md`, States.
5. The files the Code section names.

## Known facts

- A port is a trait in `repository.rs` with adapters in `crates/dbtablesketch-server/src/infrastructure/db/sqlite/` and `crates/dbtablesketch-server/src/infrastructure/db/postgres/` and their shared statements in `crates/dbtablesketch-server/src/infrastructure/db/<name>_sql.rs`; `versions` and `discussions` are the patterns. A write takes a `LevelCheck` and judges it in its own transaction (`begin_checked_write`), which also makes writes on one diagram wait for each other.
- `expired` is never stored: it is an open row whose `expires_at` is not after now. The limit of 100 counts only rows that are open and not expired, inside the transaction that adds or reopens one.
- `api_idempotency_keys` came with `api-creating`; whether it has `proposal_id` already stands in that plan's Handoff. SQLite cannot add a foreign key to an existing column by `ALTER TABLE` with a default, so the table may have to be made again: `migrations.rs` tests that rows survive.
- `patch` and `first_changes` can be megabytes: no list reads them.
- The digest relies on `serde_json`'s maps being sorted. A dependency that turns on the feature `preserve_order` would change that in the server alone, and every Apply would answer `review_outdated`. So one fixed digest is compared in the core's tests, in the browser's WASM test and in the server's.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/proposals/` (new: `mod.rs`, `proposal.rs`, `repository.rs`), `crates/dbtablesketch-server/src/infrastructure/db/proposal_sql.rs`, `crates/dbtablesketch-server/src/infrastructure/db/sqlite/proposals.rs`, `crates/dbtablesketch-server/src/infrastructure/db/postgres/proposals.rs` (new), `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/tests/proposal_store.rs`, `crates/dbtablesketch-server/tests/proposal_digest.rs` (new).

1. **The table** as `06-data-model.md` has it: gone with the diagram, `sent_by` null with the account, `applied_version_id` null with the version.
2. **`Proposal`** with `state_at(now)` that knows `expired`, and a list entry without the patch.
3. **The port**: add, list by open or closed (newest first, 50 after a cursor), find, decline, reopen, delete, count of open ones. A decision on a closed or expired one answers with the state and who closed it, and writes nothing.
4. **Reopen** clears who, when, the reason, the revision and the version, and gives 30 days from now.
5. **The digest**: a fixture with a patch and its digest beside `packages/core-protocol/fixtures/schema-patch`, read by all three tests.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/proposal_store.rs` names PR-06.1 to PR-06.3 and PR-01.4 and passes on both databases, with a fake clock at the second before and the second of the expiry.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No statement reads `patch` for a list.
- Tick this part in README Status and rewrite README Handoff.
