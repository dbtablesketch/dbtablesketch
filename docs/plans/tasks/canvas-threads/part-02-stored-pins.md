# Part 2: Pins on the server

## Goal

A discussion can have a place, and one without stays as it was.

## Read first

1. This plan's README and part 1's Handoff.
2. DS-11.3, DS-13.2 and DS-13.3 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Discussions in `docs/plans/06-data-model.md`.
4. The routes of discussions in `docs/plans/09-core-interface.md`.
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/discussions/anchor.rs` has the anchor, `dto.rs` the bodies, `crates/dbtablesketch-server/src/infrastructure/db/discussion_sql.rs` the statements for both databases. Two nullable columns can be added by `ALTER TABLE` in both.
- Sending the same ids again answers as the first time (DS-01.2): the pin of a second request counts for nothing.
- `PUT .../anchor` wants a `pin` for a canvas thread and none for a discussion, else 422: so a tab from before the upgrade cannot take a canvas thread's pin away.
- The bounds of the canvas are the core's, for the places of tables: use them.
- The spot of a pin whose object goes is written where `last_anchor_name` is (`{S}src/features/live/sent_batch.rs`, the adapters' `documents.rs`), from the document before the change, for each way of deleting. A group has no box in the document: it comes from its members, and the core works it out; a group whose tables go in the same batch had them before it.
- Connecting to a note answers 422 `invalid_fields` when `pin` is given.
- The summary has a line for each anchor. It counts discussions alone from now on. The pins are a list of their own in it: thread, anchor, place, who started it, number of answers, unread, resolved; with the number of unread canvas threads beside the one of discussions.
- `tests/discussions_in_public.rs` compares every public answer: one of its threads gets a pin.
- Work locally: do not push. The adviser pushes the branch after each part it has read; no pull request is open, so no CI runs on it.
- D8: the server sends who started a thread, and no color.
- Two other branches change the server too: `feat/profile-photo` adds a photo to the people in answers, and `feat/follow-and-draw-together` changes `features/live/`. Keep changes to `features/live/sent_batch.rs` small, and take the next free number for the migration after looking at `git show feat/profile-photo --stat -- crates/dbtablesketch-server/migrations` and the names in that branch, so that no two migrations have one number.
- One `cargo` command at a time, no `cargo test`, `clippy` without `--all-targets`, and `cargo clean` at the end. Another session writes browser tests and needs no cargo.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/discussions/anchor.rs`, `dto.rs`, `repository.rs`, `service.rs`, `crates/dbtablesketch-server/src/infrastructure/db/` (`discussion_sql.rs` and both adapters), `crates/dbtablesketch-server/tests/discussion_pins.rs` (new), `crates/dbtablesketch-server/tests/discussions_in_public.rs`, `crates/dbtablesketch-server/tests/discussions_in_documents.rs`, `docs/plans/06-data-model.md`.

1. **The columns** `pin_x`, `pin_y`, `last_spot_x`, `last_spot_y`, each pair set or not.
2. **Start** with a pin, **move** it, attach elsewhere with and without one; the refusals store nothing.
3. **The summary's pins** in one statement, for 500 threads; **the list** of one tab or the other, its Mark all as read, and the numbers for the move's dialog.
4. **A deleted table and group**, by a batch, a save, a restore: the answers give the spot while the object is gone, and the place on it once it is back. A pin moved or connected meanwhile stays where it was put.
5. **An upgraded database** with discussions of the last release.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/discussion_pins.rs` names DS-11.3, DS-13.2 and DS-13.3 and passes on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Moving a pin raises `discussion_count` as attaching does, and makes nothing unread.
- Tick this part in README Status and rewrite README Handoff.
