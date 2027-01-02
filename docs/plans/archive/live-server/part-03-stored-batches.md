# Part 3: Stored batches

## Goal

A confirmed change is in the database, and whoever reads a diagram gets it.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/plans/06-data-model.md`, Real-time editing (Phase 3).
3. RT-07.3, RT-07.5, RT-04.7 and RT-04.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- The next migration is 0014 once `email-sending` is merged (it has 0013); look at both `migrations/` folders.
- The stored document is read in `find` (`GET`), `find_shared`, and by the statement that tags a version, which copies `diagrams.document` inside SQL (`INSERT ... SELECT`, `sqlite.rs` and `postgres.rs`). It is written in `save`. Look for more with `grep -rn 'document' src/infrastructure/db`.
- The list's name, description, dialect and table count are columns (`DiagramListFields`), read from the document at each save.
- `tests/common/` reads a whole database as `contents()`, and `teams_migration.rs` shows how a migration is tested on old data.
- An account's deletion goes through `account_deletion_sql.rs`: `user_id` of a batch becomes null there.
- `people-and-guests` is on `develop` since part 1 began (`b4119d27`). Merge `develop` in first (`git fetch && git merge origin/develop -m "chore:[#1053] merge develop into feat/live-server"`): it changed the reads of a level, accepting an invitation and the lock order in `postgres.rs`, and has more readers of a diagram.
- The migration is 0014. `audit-log` (#1162) runs beside this task and takes 0015; it changes the writes of teams, grants, sharing, `DiagramRepository::delete` and `VersionRepository::delete` in both adapters. Leave those functions as they are where you can, and keep new SQL in files of its own.
- Begin with the check runs of `19532ac5`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/migrations/`, `crates/dbtablesketch-server/src/features/live/repository.rs` (the port), `crates/dbtablesketch-server/src/infrastructure/db/batch_sql.rs` and both adapters, `crates/dbtablesketch-server/src/features/diagrams/`, `sharing/`, `versions/` (their readers), `crates/dbtablesketch-server/tests/diagram_batches.rs`, `migrations.rs`.

1. **The migration**: `diagram_batches` and `diagrams.document_revision`, equal to `revision` for every diagram that is there.
2. **`append_batch`**: in one transaction judge the level, take revision `n + 1` only while the stored one is `n`, store the batch, raise `revision`, `updated_at` and the list's fields. The answers: stored, another revision came first, this `batch_id` is known (with its stored batch).
3. **`write_document`**: stores the document with its `document_revision`, only when that is newer than the stored one, and deletes batches older than 24 hours that are in it.
4. **`batches_after(revision)`**: the ones after it, or that they are gone.
5. **One function reads a document**: the stored one with the batches after it run on it (`LiveDocument`), off the request threads. `GET`, the shared view with its `ETag`, the shared versions' current one, tagging a version and Make public use it. Without batches the text goes out as it is stored, unread, as today.
6. **Deleting** a diagram, a team or an account takes or empties the rows.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Rust tests on both databases: 50 stored batches and then each reader, with the document written back at none, at the 25th and at the last.
- A test finds every statement that reads `diagrams.document`, so a new reader has to use the function.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A diagram without batches costs `GET` no more than one query more than before.
- Tick this part in README Status and rewrite README Handoff.
