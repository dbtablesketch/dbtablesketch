# Part 1: Threads and messages

## Goal

A thread can be started on each kind of object and answered, once for each request however often it is sent.

## Read first

1. This plan's README.
2. D27 in `docs/plans/04-decisions.md`.
3. Discussions (Phase 3, D27) in `docs/plans/06-data-model.md`.
4. DS-01 and DS-10.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `features/embeds/` is the newest small feature with routes, service, port and both adapters; copy its shape. The port goes into `AppState` as `Arc<dyn Trait>`.
- `begin_checked_write(level_check, diagram_id)` of both adapters opens the transaction, judges the level and answers 404 or 403.
- The stored document can lack the batches after it (`infrastructure/db/document_sql.rs`): `DiagramRepository::find` gives it with all of them. On 2,000 tables that takes many milliseconds, so it comes before the transaction and off the threads that answer (`spawn_blocking`).
- `email-notifications` is merged with migrations 0016 to 0018, so the next free number is 0019. `live-code` (#1174) is merged soon and may take one: look again before the first push.
- PostgreSQL refuses a text with the character U+0000 with an error of its own, which would answer 500.
- Ten thousand emoji written as `\ud83d\ude00` are 120 kB of JSON; `route_with_body_limit` gives a route its limit.
- `tests/diagram_moves.rs` lists the tables that stay with a diagram that moves and fails for a new one.

## Code

Files: `crates/dbtablesketch-server/src/features/discussions/` (new: `mod.rs`, `routes.rs`, `handlers.rs`, `service.rs`, `repository.rs`, `dto.rs`, `anchor.rs`, `message_text.rs`), `crates/dbtablesketch-server/src/infrastructure/db/discussion_sql.rs`, `sqlite/discussions.rs` and `postgres/discussions.rs` (new), a migration for each database, `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/src/routes.rs`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/tests/common/diagram_requests.rs`, `crates/dbtablesketch-server/tests/diagram_moves.rs`, `crates/dbtablesketch-server/tests/discussion_threads.rs` (new), `docs/plans/06-data-model.md`.

1. **The migration**: `diagrams.discussion_count` (0 at first), `discussion_threads`, `discussion_messages`, `discussion_reads`, `diagram_discussion_reads` as in the data model with D2 to D5. Threads, messages and marks go with the diagram and with their thread by `ON DELETE CASCADE`; a deleted account becomes null in `started_by`, `resolved_by` and `author_user_id`, and its marks go. `(thread_id, number)` is unique. An index for the list of a diagram's threads by status and newest message. Write the changes to the data model into `06-data-model.md`.
2. **`anchor.rs`**: `Anchor` (`table`, `group`, `note` with an id, or `diagram` without one) and one function that looks it up in a document. An id of another kind is not found.
3. **`message_text.rs`**: trims nothing it stores; refuses what is empty after trimming, over 10,000 code points, or has U+0000, each as a 422 with the field `text`.
4. **`POST /discussions`** and **`POST /discussions/{thread_id}/messages`** (row `Discuss`): 201 with the thread, and with the message. Ids are checked as a diagram's are. A reply to a resolved thread opens it again in the same transaction (DS-04.2).
5. **Sent again**: inside the transaction the ids are looked up first. The same person's same message of the same thread answers as the first time and stores nothing, also when the anchor is gone meanwhile, so look before the anchor is judged; any other owner of an id is 409 `id_taken`.
6. **The answer** of a thread: id, anchor, status, who started it and when, who resolved it and when, its messages; of a message: id, number, author (`id` and `name`, null for a deleted account), text, `created_at`, `edited_at`.

## Steps

1. `git pull` on `feat/discussions-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-01.1 (each kind), DS-01.2, DS-01.3 (20 replies at once) and DS-10.4 have Rust tests on both databases.
- A test finds the diagram's `revision` and `updated_at` as before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A refused request leaves every table as it was.
- Tick this part in README Status and rewrite README Handoff.
