# Part 5: Asked twice, made once

## Goal

A script that lost the answer asks again without a second diagram.

## Read first

1. This plan's README and part 4's Handoff.
2. AP-06.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. `api_idempotency_keys` in `docs/plans/06-data-model.md`.
4. D29 in `docs/plans/04-decisions.md`, Sent twice.
5. The files the Code section names.

## Known facts

- The table holds `proposal_id` too, for a later task: whether the column comes now or with that table is this part's choice; SQLite cannot add a foreign key to an existing column.
- The row goes with the token and with the diagram, so a deleted diagram frees its key by itself.
- What counts as the same body: the bytes as they were sent, by their SHA-256. A JSON text with other white space is another body, and the description says so.
- `crates/dbtablesketch-server/src/features/api_tokens/daily_clean_up.rs` deletes old tokens each day: the keys older than 24 hours go there too, and are ignored before that by their time.
- The answer to the second request is made from the stored diagram as it is now; `warnings` and `skipped` of the first are not stored. AP-06.6 says that it answers with the first diagram: decide whether the lists are empty then, and say it in the description.
- `assistant-server` runs beside this task and has a migration 0025 of its own. This task merges first and takes 0025; the other moves up when it brings develop in. Nothing to do here but to look at develop before the number is final.
- A key's row must be freed on every way out of the spawned task, a panic in the import included, and it must not be written while the request only waits for a place unless `still_creating` is what a second request should get then: say in Decisions which it is.
- Begin with the check runs of `866d736c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/api/idempotency.rs` (new), the ports in `crates/dbtablesketch-server/src/infrastructure/db/`, `crates/dbtablesketch-server/src/features/api/creating.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `crates/dbtablesketch-server/tests/v1_idempotency.rs` (new).

1. **The key**: 1 to 255 visible ASCII characters, else 422.
2. **The states**: free, running (409 `still_creating` with `Retry-After`), made (201), another body (422 `idempotency_key_reused`).
3. **Two at the same moment**, on both databases, make one diagram.
4. **What frees it**: 24 hours, a deleted diagram, an import that failed, a server that stopped in between.
5. **Another token's key** is another key.

## Steps

1. `git pull` on `feat/api-creating`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/v1_idempotency.rs` names AP-06.6 and passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No key and no body is in a log line.
- Tick this part in README Status and rewrite README Handoff.
