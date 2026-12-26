# Part 1: The tables

## Goal

A database of the last release gets the new tables and loses nothing.

## Read first

1. This plan's README.
2. Teams and access in `docs/plans/06-data-model.md`.
3. D24 in `docs/plans/04-decisions.md`.
4. TM-03.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `diagrams.owner_user_id` is `NOT NULL` with `ON DELETE CASCADE`; it has to become nullable, and a check holds exactly one of `team_id` and `owner_user_id`.
- **Danger:** SQLite is opened with `foreign_keys(true)`, and a test holds that every migration runs in a transaction, where that pragma cannot be changed. Rebuilding `diagrams` then runs `DROP TABLE diagrams`, which first deletes its rows and so cascades into versions, favorites, thumbnails and share images: all of them would be lost.
- `sv_07_3_a_database_from_before_versions_gets_their_table_and_keeps_its_diagrams` in `tests/migrations.rs` is the pattern for an old database.

## Code

Files: `crates/dbtablesketch-server/migrations/sqlite/` and `postgres/` (`0012`, after `0011_snapshots.sql`), `crates/dbtablesketch-server/src/infrastructure/db/sqlite.rs`, `crates/dbtablesketch-server/tests/teams_migration.rs`.

1. **The test first**: a database at the last release's migrations with two users, diagrams, versions, favorites, thumbnails and share images. After the migration every row is there, both lists are the same, and each still gets 404 on the other's diagram.
2. **SQLite**: run the migrations on a connection of their own with `foreign_keys(false)`, then `PRAGMA foreign_key_check` (a row is an error and the server does not start), close it and open the writer as today. The migration makes the new table, copies, drops, renames and makes every index and check again.
3. **PostgreSQL**: `ALTER TABLE ... DROP NOT NULL`, the new columns and the check.
4. **`creator_user_id`** is the owner for the diagrams that are there.
5. **An index** for each way a level is read: grants by user, grants by group, members by user, diagrams by team.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-03.8 has its test on both databases.
- The test fails when the migration runs with foreign keys on.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The number of rows of every table that hangs on `diagrams` is compared, not only of `diagrams`.
- Tick this part in README Status and rewrite README Handoff.
