# Part 1: Folders on the server

## Goal

A place has folders, and they tell nobody more than they may know.

## Read first

1. This plan's README.
2. D24 in `docs/plans/04-decisions.md` (Where a diagram lives, the rights matrix, Moving a diagram, Folders).
3. DM-02 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. Teams and access in `docs/plans/06-data-model.md`.
5. The files the Code section names.

## Known facts

- The table `folders` and `diagrams.folder_id` (null when the folder goes) are there since migration 0012, without a unique index on the name.
- `DiagramRepository::list` answers `DiagramListEntry` for a `DiagramPlace`; the level of each is found by `grant_sql.rs`.
- A write on a team starts with `begin_checked_team_write(role_check, team_id)`, which locks the team; a write on a diagram judges its `LevelCheck` in the transaction.
- Row B2 has no line in `TEAM_ROUTE_RULES` yet (`features/teams/route_rules.rs`), and says so in its comment. B2 is not among the rows of SV-12.1, so folders write no event.

## Code

Files: `crates/dbtablesketch-server/src/features/folders/` (new: `mod.rs`, `routes.rs`, `handlers.rs`, `service.rs`, `repository.rs`, `dto.rs`), `crates/dbtablesketch-server/src/infrastructure/db/folder_sql.rs` and `folders.rs` in both adapters, `crates/dbtablesketch-server/src/features/diagrams/` (the list, the route), `crates/dbtablesketch-server/src/features/teams/route_rules.rs`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/tests/folders.rs`.

1. **`GET`, `POST`, `PATCH`, `DELETE`** for the folders of a team and for one's own. A list answers `id`, `name`, `diagram_count` (what the person can open) and `has_other_diagrams`, sorted by name as the list of accounts is.
2. **Names**: 1 to 100 characters after trimming (422 `invalid_fields`), 409 `folder_name_taken` within the place, also when two are made at the same moment.
3. **`PUT /api/diagrams/{diagram_id}/folder`** with `folder_id` or null: row A3, 422 `folder_not_found` for a folder of another place or none, `revision` and `updated_at` stay. Lock so that a folder deleted at the same moment leaves the diagram without one.
4. **The list of diagrams** answers `folder_id` for each. On Shared with me it is left out: a guest does not learn of a team's folders.
5. **Deleting** leaves the diagrams in the place.

## Steps

1. `git pull` on `feat/places-and-folders`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-02.1, DM-02.2, DM-02.3's server half and DM-02.5 have Rust tests on both databases, with an owner, a member, a guest and an outsider.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `contents()` before and after shows that each refusal changed nothing.
- Tick this part in README Status and rewrite README Handoff.
