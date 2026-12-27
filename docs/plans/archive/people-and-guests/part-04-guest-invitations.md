# Part 4: Guest invitations

## Goal

Inviting to a diagram follows the same rules as inviting to a team.

## Read first

1. This plan's README and part 3's Handoff.
2. TM-01.2 to TM-01.7, TM-06.1, TM-06.2 and TM-06.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. `docs/plans/archive/teams-and-levels/README.md`, Handoff: Invitations, An invitation works by one pure rule, For `people-and-guests`.
4. The files the Code section names.

## Known facts

- `features/invitations/` knows only teams (`TeamInvitation`, `is_open` in `invitation.rs`); the table has `diagram_id` and `level` already.
- `END_MEMBERSHIP` in `team_sql.rs` deletes the team's invitations for a person's email and those they made, not yet the ones to the team's diagrams.
- `email-sending` is in the server too (its part 4, with migration 0013) while part 4 runs: look with `pgrep -x cargo` before each `cargo` command and wait for the other one, and add lines to shared files without moving any.
- Begin with the check runs of `fc76e69c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/invitations/`, `crates/dbtablesketch-server/src/infrastructure/db/invitation_sql.rs`, `team_sql.rs` and both adapters, `route_rules.rs`, `crates/dbtablesketch-server/tests/diagram_invitations.rs`, `invitations.rs`.

1. **Invite, list and revoke** below a diagram (row A4): `email` and `level`; edit and admin answer 422 `guest_level` with the text of TM-06.1. The list goes into part 3's answer.
2. **One type for both kinds**: what an invitation is to (a team with a role, a diagram with a level) and who could still make it: here the level admin on the diagram, read in the same transaction.
3. **Read, accept and sign up** take the token of either kind; reading a diagram's gives its name, the inviter's name, the level and the email, never the team's name.
4. **Accepting** stores a direct grant. Somebody in the team by then gets one too and is no guest; a grant that is there already is never lowered. Decide and record what happens to a guest with view who accepts comment.
5. **Ending a membership** deletes the invitations that person made for the team's diagrams, and those for their email to them.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-06.1 and TM-06.2 have Rust tests, with TM-01.2 to TM-01.6's steps run for both kinds.
- TM-01.7's test covers invitations to a diagram.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The 404 of a used, expired, replaced, revoked and unknown link is one body for both kinds.
- Tick this part in README Status and rewrite README Handoff.
