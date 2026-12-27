# Part 2: Moving on the server

## Goal

A diagram changes its place whole, and nobody keeps or gets a right by accident.

## Read first

1. This plan's README and part 1's Handoff.
2. D24 in `docs/plans/04-decisions.md` (Where a diagram lives, the rights matrix, Moving a diagram, Folders).
3. DM-06.4 to DM-06.6 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. TM-05.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. Lock order in the Handoff of `docs/plans/archive/teams-and-levels/README.md` (`grep -n`).
6. The files the Code section names.

## Known facts

- The lock order: teams first, by id, then the diagram. The Handoff of `teams-and-levels` says that a move locks both teams `FOR UPDATE`, and that `set_grant` then has to check that the diagram is still in the team it locked.
- What a new diagram of a team gets is `INSERT_DEFAULT_GRANTS` (`grant_sql.rs`) and admin for its creator, in `create`.
- Row A5 (a team's diagram: only an owner or admin of the team, not somebody with an admin grant) has no `RightsRow` yet. A moved personal diagram belongs to its mover: `owner_user_id` and `team_id` change together (`diagrams_one_place`).
- Invitations to a diagram, embed tokens, favorites, thumbnails and versions hang on the diagram's id. A favorite of somebody who lost access shows nowhere, but would come back with a new grant: decide and record it.
- A save judges its level in its own transaction, and a live batch too (`append_batch`), so both meet a move there. Connections of people who lost access close with their check every 30 seconds.
- Part 1's tests (`tests/folders.rs` on both databases, and the tables of route rules) run for the first time on `ded48867`: let `rust (ubuntu-latest)` and the server tests on PostgreSQL run to their end before your first push.
- `live-server` is on `develop`: `diagram_batches` and `diagram_documents` hang on the diagram's id and stay with a move. A `PUT` while somebody is connected goes through `LiveService::save_document` and `append_batch`, which judge the level in their transaction.
- `user-management` lets an admin name a new owner of a team while deleting an account (`postgres/account_deletion.rs`): it locks the teams first too.
- Begin with the check runs of `ded48867`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/diagrams/` (`place.rs` for the pure rule, `service.rs`, `handlers.rs`, `routes.rs`, `repository.rs`), `crates/dbtablesketch-server/src/infrastructure/db/diagram_move_sql.rs` and `diagram_moves.rs` in both adapters, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/src/features/audit/` (the kind), `apps/web/src/lib/features/audit/describe-audit-event.ts`, `apps/web/src/lib/i18n/audit-messages.ts`, `crates/dbtablesketch-server/tests/diagram_moves.rs`.

1. **The rule**, pure and tested alone: who may move from where to where, in the order 404 for the diagram, 403, 404 for the target team. Moving to the place it is in already changes nothing and answers 204.
2. **The move** in one transaction: grants, group grants, guests, invitations, embed tokens and folder go; the groups' defaults and an admin grant for the mover come. Id, document, `revision`, versions, batches, visibility and share id stay.
3. **`GET /api/diagrams/{diagram_id}/place?team_id=`** (or none for Personal) says before a move how many people lose access and whether there is a public link; the mover is not counted, and nobody is named.
4. **At the same moment**: a save, a live batch, `set_grant`, accepting an invitation, removing the mover from the target team, deleting either team. Each ends in one of the two orders.
5. **The event** `diagram_moved` in the log of each team (D5).

## Steps

1. `git pull` on `feat/places-and-folders`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-06.4, DM-06.5 without discussions, DM-06.6 and TM-05.4 for a moved diagram have Rust tests on both databases, one of them with a trigger or a refused statement that breaks the move halfway.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A test compares the tables that name `diagrams` with the list the move knows, so a new one has to be thought of.
- Tick this part in README Status and rewrite README Handoff.
