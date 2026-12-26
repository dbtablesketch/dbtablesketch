# Part 2: One function for levels

## Goal

One place in the server knows what a person may do with a diagram.

## Read first

1. This plan's README and part 1's Handoff.
2. D24 in `docs/plans/04-decisions.md` (Levels, rows A1 to A5).
3. TM-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- Today the repositories take `owner_user_id` and search with it, so another user's diagram is a missing one; the diagram, version and sharing features all do this.
- Rust orders an enum by its variants, so `none < view < comment < edit < admin` can be derived.
- From part 1: the PostgreSQL migration had not run anywhere when part 1 ended. Look at `server tests (PostgreSQL 15)` first and fix what failed there before anything else.
- `tag` in both adapters stores `owner_user_id` as a version's author; with a level from a grant the author is the person who tags, not the owner.
- `diagrams.owner_user_id` is null for a team's diagram, so a query that joins or reads it as text must not fail or drop the row.
- Begin with the check runs of the branch's newest commit (the handover after `63d42088`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/access/` (new: `level.rs`, `repository.rs`, `service.rs`, `mod.rs`), the services of `diagrams`, `versions` and `sharing`, `infrastructure/db/`.

1. **`AccessLevel`**, and one query that gives the highest level of a user on a diagram over all sources of D24's table.
2. **`require_level(user, diagram_id, needed)`**: 404 with none, 403 `forbidden` when it is too low.
3. **Every service** asks it, then works by the diagram's id alone. A write checks the level in the same transaction as it writes, so a grant that ends in between never lets one through.
4. **`access`** in `GET /api/diagrams/{diagram_id}` and in each entry of the list.
5. **Version rows** (A3 and A4): deleting one's own needs edit, another person's admin.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-03.2 has a test for each source and for the highest of several; TM-03.3 has one.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `grep owner_user_id` finds it only in creating, listing Personal, account deletion and the level query.
- Tick this part in README Status and rewrite README Handoff.
