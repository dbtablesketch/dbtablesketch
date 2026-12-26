# Part 6: Diagrams in a team

## Goal

A diagram lives in one place, and lists show only what a person may open.

## Read first

1. This plan's README and part 5's Handoff.
2. DM-06 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. TM-01.8 and TM-01.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `POST /api/diagrams` stores the document's own id, unique across everybody; `delete_account` relies on the cascade of `owner_user_id`.
- From part 5: `user_groups.rs`, `diagram_grants.rs` and the changed `create` had not run anywhere; read them in CI first on both databases, and CodeQL.
- Deleting a team and deleting an account lock every team they touch `FOR UPDATE` first, in the order of the team ids, so two of them cannot wait for each other in a circle; then what hangs on it, in the order Handoff gives.
- A team that goes takes its diagrams along, so their versions, favorites, thumbnails and share images go too; the test counts the rows of every table, as TM-03.8's does.
- The 2,000 diagrams of the list's query plan are measured in CI, not on the laptop.
- Begin with the check runs of the branch's newest commit (the handover after `d03e9153`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/diagrams/`, `teams/`, `accounts/`, `crates/dbtablesketch-server/tests/team_diagrams.rs`, `account_deletion.rs`.

1. **`POST /api/diagrams?team_id=`** with the grants of part 5, in one transaction.
2. **The list** with `team_id` and with `shared`: the level is worked out in the one query, not once for each diagram; check the query plan's index with 2,000 diagrams.
3. **Deleting a team** after its name, in one transaction, with a failure in the middle that leaves everything (a trigger in the test).
4. **Deleting an account**: `last_owner` with the teams' names, the teams where the person is alone go, diagrams elsewhere stay without a creator.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-01.8, TM-01.9, TM-02.5 and DM-06.2 have Rust tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Nobody finds a diagram in a list that they cannot open.
- Tick this part in README Status and rewrite README Handoff.
