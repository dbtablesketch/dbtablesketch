# Part 5: Code on the server

## Goal

A self-hosted server takes typed code over the connection, and a large text slows nobody else down.

## Read first

1. This plan's README and part 4's Handoff.
2. `docs/plans/09-core-interface.md`, Live editing (Phase 3), without Discussions on the connection.
3. RT-06.8, RT-01.9 and RT-04.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. Real-time editing (Phase 3) in `docs/plans/06-data-model.md`.
5. The files the Code section names.

## Known facts

- `features/live/service.rs` has `refuse_code_changes`; `sent_batch.rs` runs a batch, `stored_document.rs` runs stored ones again, `repository.rs` has `BatchContent`, stored as JSON in `diagram_batches.batch`: old rows have no `code_changes`.
- While a batch runs, the document is taken out of the open diagram (D18 of `live-server`); a reader kept with it has to go the same way.
- `tests/live_order.rs` has the test with two `AppState`s, `examples/live_batch_speed.rs` the time of a batch through the service.
- A diagram's memory limit of RT-01.9 (10 times its JSON) counts the reader too.
- `tests/common/live_client.rs`: `LiveServer` and `LiveClient`.
- `rust (windows-latest)` has not finished on any commit since part 4b's code (`45b5f0ca` was cancelled by the next push): read it on the commit below before your first push.
- `develop` has moved on: `private-embeds` (#1188) is merged and reads the same documents (`features/embeds/`, `document_sql.rs`), and `email-notifications` (#1195) takes migration 0016. Merge `develop` in with your first push, and look at the next free migration number again right before the pull request is ready; the task that merges second takes the next one.
- The adviser reads the code of part 4b while you work and sends what it finds into this tab.

## Code

Files: `crates/dbtablesketch-server/src/features/live/` (`sent_batch.rs`, `stored_document.rs`, `repository.rs`, `live_diagram.rs`, `service.rs`, `messages.rs`), `crates/dbtablesketch-server/src/infrastructure/db/batch_sql.rs`, `crates/dbtablesketch-server/tests/live_code.rs` (new), `docs/plans/06-data-model.md`, `09-core-interface.md`.

1. **`code_changes`** go through `LiveDiagram` as operations do: known `batch_id`, level, length, run, append, tell. `code_conflict` is one of the refusals.
2. **Stored batches** keep `code_changes` and `schema_change`; reading a diagram runs them without a reader. A batch stored before this version still reads.
3. **The reader** is made with the first batch that needs it and dropped with the open diagram; after a conflict with another server it starts again.
4. **Readings run on threads of their own**, at most as many at once as the machine has cores less one, and at least one, so that many large diagrams cannot take every blocking thread. Record the number in Decisions.
5. **RT-06.8** as a test in CI: typed changes on 2,000 tables through the service, and meanwhile the batches of another diagram within RT-01.9's time; with SQLite and PostgreSQL.
6. **Two servers** both take code for one diagram: RT-04.9's test with code among the batches.
7. **The description** of the pull request: what is there, that no editor uses it yet, and the measured numbers.

## Steps

1. `git pull` on `feat/live-code`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- RT-06.8 has its test, and the numbers stand in Handoff.
- Rust tests on both databases: two people type over the connection, `GET` and the shared view have the text, and a killed and started server has it too.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No log line holds code.
- The sizes of the image before and after stand in Handoff.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
