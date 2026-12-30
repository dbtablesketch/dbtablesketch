# Part 7: Told to the right people only

## Goal

Who has the diagram open hears of a proposal, and nobody without a level ever does.

## Read first

1. This plan's README and part 6's Handoff.
2. PR-01.1, PR-01.5, PR-02.2, PR-07.2 and PR-07.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The live message `proposal` in `docs/plans/09-core-interface.md`.
4. DS-06.7 and DS-10 there, the pattern of the discussions.
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/tests/discussions_in_public.rs` compares the bytes of every route in `PUBLIC_ROUTES` before and after a write; `discussions_in_documents.rs` does it for files, copies and versions.
- `crates/dbtablesketch-server/src/features/live/messages.rs` has the messages of the socket. What the browser of today does with one it does not know: look in `apps/web/src/lib/` where they are read; an editor that is open during an upgrade must not fail over it.
- Expiry sends no message: no job notices it. The panel works it out from `expires_at`.
- The move dialog: `crates/dbtablesketch-server/src/features/diagrams/place.rs` answers the number of discussions, `apps/web/src/lib/i18n/move-diagram-messages.ts` has the sentence. The proposals go beside it, none are not mentioned.
- Deleting an account goes through `account_deletion_sql.rs`; a suspended person's proposals stay as they are, with the name.
- Part 5's commit `86bf40df` passed every Rust, SQLite, PostgreSQL, `performance` and `server e2e` job. Part 6's tests run for the first time on this part's starting commit: a failure there is this part's first commit.
- D21 stands (adviser, 2026-12-30), with its reason put right in README in this part: the digest catches an edit made while a review is open. An object that the proposal deletes and that somebody edited between the sending and the first look gets no label; the review lists it whole as it is now, and that is all a person is told. Keep this in Handoff for `proposals-panel`, and the adviser puts it into the words of PR-05.3 at the fold.
- `develop` has two more commits since the merge (the README's banner), which touch nothing here. `assistant-server` (#1366) may merge while this part runs: its migration is 0026 too. When it is on develop at the time of a push, merge develop in and move this branch's migration to 0027 in both folders, with `LAST_MIGRATION_BEFORE_PROPOSALS` in `tests/migrations.rs`.
- The move dialog is the only thing this part changes in the app. No text says that proposals can be seen anywhere yet, so its sentence says only that they move along.
- Begin with the check runs of `25820cda`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/live/messages.rs`, `crates/dbtablesketch-server/src/features/live/service.rs`, `crates/dbtablesketch-server/src/features/proposals/service.rs`, `crates/dbtablesketch-server/src/features/diagrams/place.rs`, `dto.rs`, `crates/dbtablesketch-server/src/infrastructure/db/diagram_move_sql.rs`, the move dialog in `apps/web/src/lib/features/dashboard/`, `apps/web/src/lib/i18n/move-diagram-messages.ts`, `crates/dbtablesketch-server/tests/live_proposals.rs`, `crates/dbtablesketch-server/tests/proposals_in_public.rs`, `crates/dbtablesketch-server/tests/proposals_of_accounts.rs` (new), `apps/web/tests/server/` for the dialog.

1. **`proposal`** with `proposal_id`, `change`, `user_name` and `open_count` after each write, to those with view; none before it is stored.
2. **PR-01.1**: rows, `revision`, `updated_at`, versions, thumbnail and a listening connection, before and after sending.
3. **PR-01.5**: public routes, embeds, the private embed's token, `schema-full`, files, copies, versions; the move takes them along and the dialog names them.
4. **PR-07.2**: each deciding route with a token of either scope, and the table of `/v1` holds none that decides.
5. **PR-07.5**: access lost, suspended, deleted.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-01.1, PR-01.5, PR-07.2 and PR-07.5 have tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A person with the level none on the diagram gets no message, also when the level ended while connected.
- Tick this part in README Status and rewrite README Handoff.
