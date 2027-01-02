# Part 1: The last name

## Goal

Whoever reads a discussion a month later knows what it was about.

## Read first

1. This plan's README.
2. D27 in `docs/plans/04-decisions.md`, Where a thread hangs.
3. DS-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. Discussions in `docs/plans/06-data-model.md`.
5. The files the Code section names.

## Known facts

- `discussion_threads.last_anchor_name` is there and null; `PUT .../anchor` clears it (`crates/dbtablesketch-server/src/infrastructure/db/discussion_sql.rs`).
- Every live change goes through `append_batch` (`crates/dbtablesketch-server/src/infrastructure/db/sqlite/batches.rs`, `postgres/`), which holds the diagram's row; its document runs in `run_sent_batch` (`features/live/sent_batch.rs`), where the document before and after are both at hand. A whole document that is saved while nobody is connected goes another way: find every place that writes `diagram_documents`.
- On 2,000 tables a batch has 20 ms (RT-01.9): compare ids only when the change can take an object away, or measure that comparing sets costs under 1 ms.
- A batch that is run again after a lost answer finds itself stored and must not write the name anew.
- The answers of the list and of a thread have no last name yet.
- `DiagramRepository::save` (`infrastructure/db/sqlite.rs`, `postgres.rs`) gets the new document alone, as `DiagramChange`. Find where the stored one can be read in the same transaction, and read it only when the diagram has threads. `write_document` in `batches.rs` only writes back what batches already did: nothing goes there.
- The list is read by `SELECT` texts in `infrastructure/db/discussion_sql.rs`, its query is `ThreadListQuery` in `features/discussions/page.rs`; an unknown status is 422 `invalid_fields` there.

## Code

Files: `crates/dbtablesketch-server/src/features/discussions/` (`anchor.rs`, `dto.rs`, `repository.rs`), `crates/dbtablesketch-server/src/features/live/sent_batch.rs`, `repository.rs`, `crates/dbtablesketch-server/src/infrastructure/db/` (both databases, `batch_sql.rs`, `discussion_sql.rs`), `crates/dbtablesketch-server/tests/discussion_deleted_objects.rs` (new), `docs/plans/06-data-model.md`, `docs/plans/09-core-interface.md`.

1. **`names_of_removed(before, after)`**: the tables, groups and notes that went, each with its name; a table outside the default schema with its schema.
2. **`NewBatch.removed_objects`**, written with the batch in one statement for each object that has threads.
3. **The save without a connection** the same way, for a `PUT` and for a restored version.
4. **`last_anchor_name`** in the list and in a thread, beside `anchor`.
5. **The list for one object**: `anchor_kind` and `anchor_id` in `ThreadListQuery`, one without the other refused, with the same pages and order; both databases, with a look at whether an index is used.
6. **Tests on both databases**: each kind deleted by an operation, by typed code and by a `PUT`; open and resolved threads with all their messages; back by an undo, a redo, a restored version and a `PUT`; a restored version without the object; a batch that is refused writes nothing.

## Steps

1. `git pull` on `feat/discussion-badges`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/discussion_deleted_objects.rs` names DS-05.1 and DS-05.2 and passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `live_batch_speed` has not become slower, with the numbers in Handoff.
- Tick this part in README Status and rewrite README Handoff.
