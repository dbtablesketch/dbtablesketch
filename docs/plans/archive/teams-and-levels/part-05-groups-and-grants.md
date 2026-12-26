# Part 5: Groups and grants

## Goal

A team decides once who gets what, and a diagram can differ.

## Read first

1. This plan's README and part 4's Handoff.
2. TM-04 and TM-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D24 in `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- Everyone has no rows in `user_group_members`; it is read from `team_members`.
- Diagrams in a team can only be made in part 6; tests insert them until then.
- From part 4: `team_roles.rs` and `team_route_roles.rs` had not run anywhere; read them in CI first on both databases, above all the races of TM-02.4.
- Every write that gives something (a grant to a person or group, a place in a group) locks the team's row before the diagram's and asks inside that transaction whether the person is in the team, or a removal at the same moment leaves a grant behind. Test this race for a grant, on both databases.
- A grant to somebody who is neither in the diagram's team nor its guest must not be a way around invitations or a way to learn who has an account: take the answer from D24 and TM-04 to TM-06, and if they do not give one, refuse as for an unknown user and write a decision.
- A user group of another team is refused in the same way as an unknown one.
- Begin with the check runs of the branch's newest commit (the handover after `616523fb`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/teams/`, `features/access/`, `crates/dbtablesketch-server/tests/user_groups.rs`, `diagram_grants.rs`.

1. **`/api/teams/{team_id}/groups`** with members; `group_name_taken` without regard to case (letters outside ASCII too, so compare in Rust or store a folded name), `built_in_group`, `not_in_team`.
2. **Default level**: null is none; changing it changes no diagram that is there.
3. **`PUT` and `DELETE`** of `/api/diagrams/{diagram_id}/access/users/{user_id}` and `.../groups/{group_id}`; both are rows of part 3's table.
4. **The function that gives a new team diagram its grants**: the groups' defaults, admin for its creator. Part 6 calls it.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-04.1 and TM-05.1 to TM-05.5 have Rust tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A grant changes neither `revision` nor `updated_at`.
- Tick this part in README Status and rewrite README Handoff.
