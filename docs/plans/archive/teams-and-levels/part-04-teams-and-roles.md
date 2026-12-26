# Part 4: Teams and roles

## Goal

A team can be made, run and left, and it never loses its last owner.

## Read first

1. This plan's README and part 3's Handoff.
2. D24 in `docs/plans/04-decisions.md` (rows B1 to B6).
3. TM-01 and TM-02 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- SQLite has one writer; on PostgreSQL two owners who demote each other need a lock on the team's row.
- From part 3: `tests/diagram_route_levels.rs` and the unit tests in `route_rules.rs` had not run anywhere; read them in CI first, on both databases. `ROUTE_RULES` is only for paths below a diagram, so the team routes get a table of their own in the same way (a route without a row must fail).
- TM-03.7's team half is tested here: the instance admin outside a team gets 404 on every route of it, equal byte for byte to an unknown team.
- What ends with a membership is deleted in one transaction in the order Handoff gives (direct grants, group grants, group members, team members), after the lock on the team's row.
- Begin with the check runs of the branch's newest commit (the handover after `8163a5bc`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/teams/` (new, per-feature layout of `10-architecture.md`), `infrastructure/db/`, `crates/dbtablesketch-server/tests/team_roles.rs`, `team_route_roles.rs`.

1. **`/api/teams`**: make (with the group Everyone), list one's own, read, rename.
2. **Members**: list, change a role, remove, leave; `last_owner` decided inside the transaction, with `SELECT ... FOR UPDATE` on the team in PostgreSQL.
3. **What goes with a membership**: direct grants, group memberships, invitations that person made; the diagrams stay.
4. **The table test** of part 3 for team routes: outsider, guest, member, admin, owner.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-01.1, TM-01.7 and TM-02.1 to TM-02.5 have Rust tests, the race of TM-02.4 on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Joining again brings no old grant back.
- Tick this part in README Status and rewrite README Handoff.
