# Part 4: Changing and deleting

## Goal

What is deleted is gone from the database, and nobody changes what somebody else wrote.

## Read first

1. This plan's README and part 3's Handoff.
2. D27 in `docs/plans/04-decisions.md`, Who may do what.
3. DS-01.6, DS-01.7 and DS-06 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- A route whose right depends on what it names has two lines in `ROUTE_RULES`, as `DELETE /versions/{version_id}` has: `Discuss` for one's own, `Change` for another person's.
- `infrastructure/db/account_deletion_sql.rs` has the statements of a deleted account, in the order in which writes on a diagram lock their rows.
- `Database::contents()` of the tests gives every row of every table.
- `acceptance` of `8901de14` has passed too, so nothing of parts 1 and 2 is open.
- `live-editor` (#1213) works in `features/live/` now, beside this task: leave that folder alone.
- Begin with the check runs of `8d064d96`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/discussions/`, both adapters, `crates/dbtablesketch-server/src/infrastructure/db/account_deletion_sql.rs` if the foreign keys are not enough, the route tables, `crates/dbtablesketch-server/tests/discussion_rights.rs`, `crates/dbtablesketch-server/tests/discussion_deleting.rs` (new), `crates/dbtablesketch-server/tests/diagram_moves.rs`.

1. **`PUT /discussions/{thread_id}/messages/{message_id}`** with `text`: 200 with the message and its `edited_at`, only its author with comment; 403 for anybody else, an admin too. The same text again changes nothing. The earlier text is in no table.
2. **`DELETE .../messages/{message_id}`**: 204 for its author with comment, and with edit for anybody's. A first message with answers keeps its row without a text; a later one goes; the last one that is left takes the thread along, a first one without a text not counted. A message that is deleted already can be neither changed nor deleted: 404.
3. **`DELETE /discussions/{thread_id}`**: with edit, or its starter with comment while every message in it is theirs, judged in the transaction, so an answer that came in the same moment is never deleted (test it with a transaction held open). A message of a deleted account is somebody else's.
4. **A deleted account** (DS-01.7): its id, name and email are in no discussion table afterwards, by its own request and by the admin's.
5. **Every level** (DS-06.1, DS-06.2): one test over every discussion route in `ROUTE_RULES`, with none, view, comment, edit, a guest with comment and no session. A person who lost the diagram by a move gets 404 (DS-06.7).

## Steps

1. `git pull` on `feat/discussions-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-01.7, DS-06.1, DS-06.3 and DS-06.4 have Rust tests on both databases; DS-06.2's, DS-06.5's and DS-06.7's Rust halves too.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- After a deletion the text is in no row of `contents()`.
- Tick this part in README Status and rewrite README Handoff.
