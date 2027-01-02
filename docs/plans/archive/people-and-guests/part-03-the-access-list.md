# Part 3: The access list

## Goal

A diagram's admin can read who may do what, and nobody else can.

## Read first

1. This plan's README and part 2's Handoff.
2. TM-04, TM-06.5 and TM-07 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D24 in `docs/plans/04-decisions.md` (Levels, rows A4 and A5).
4. `docs/plans/archive/teams-and-levels/README.md`, Handoff: Grants, Lock order, To add a diagram route.
5. The files the Code section names.

## Known facts

- `features/access/grants/` has `PUT` and `DELETE` for users and groups; `PUT` refuses everybody outside the team with `not_in_team` (its D6), also a guest until now.
- `diagram_levels_sql!` in `infrastructure/db/mod.rs` reads one person's level; the list needs all people of one diagram in one query or a few, never one for each person.
- `email-sending` is in the server too (its parts 3 and 4) while part 3 runs, so look with `pgrep -x cargo` before each `cargo` command and wait for the other one. It has changed `state.rs`, `error.rs`, `config.rs`, `routes.rs` and `scripts/ci/server-tests-on-both-databases.ts` on its branch: add lines there, move none.
- A new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. No failure message or variable name in a test may look like a secret or hold a user id, or CodeQL reports cleartext logging.
- Begin with the check runs of the branch's newest commit (the handover after `eab09cb4`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/access/grants/`, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/src/infrastructure/db/grant_sql.rs` and both adapters, `crates/dbtablesketch-server/tests/diagram_access_list.rs`, `diagram_grants.rs`.

1. **`GET /api/diagrams/{diagram_id}/access`** (row A4): the team's owners and admins, direct grants with name and email, group grants with the group's name, guests; pending invitations come in part 4. Each person has their own grant, the level they really have and the source of it.
2. **The candidates**: the team's members and groups that have no entry yet, for the dialog's search. Decide whether it is in this answer or `GET /api/teams/{team_id}/members` serves, since a diagram admin who is a member may read that (B1); write it into Decisions.
3. **`PUT` for a guest**: view and comment are stored, edit and admin answer 422 `guest_level`; TM-04.2's `not_in_team` has one body for a stranger and an unknown id. A personal diagram names only its guests.
4. **Two admins at once**, and `revision` and `updated_at` as they were.
5. **TM-07**: with edit every one of these answers 403 and the database is the same; a member with an admin grant does all of A4 here and nothing of B5, B6; removing every grant leaves the team's owners and admins.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-04.2, TM-04.6, TM-07.1, TM-07.2 and TM-07.3 have Rust tests, and the server side of TM-04.3.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The level in the list equals what the level function answers for each person in it (a test compares them).
- Tick this part in README Status and rewrite README Handoff.
