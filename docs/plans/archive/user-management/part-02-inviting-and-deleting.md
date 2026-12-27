# Part 2: Inviting and deleting

## Goal

An admin lets people in while sign-up is closed, and can delete an account without leaving a team without an owner.

## Read first

1. This plan's README and part 1's Handoff.
2. SV-10 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. D24 in `docs/plans/04-decisions.md`, row C2 and Invitations.
4. TM-01.2 to TM-01.9 in `docs/plans/acceptance/05-sharing-teams.md`, AC-02.2 and AC-02.3 in `02-diagrams-and-storage.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `InvitationTarget` is `Team` or `Diagram` (`features/invitations/invitation.rs`); the table takes one with neither, and its `CHECK`s hold for it. `InvitedRight` goes out as a field `role` or `level`.
- `sign_up_with_invitation` makes the account and leaves the invitation, which the person then accepts signed in. `ensure_invited_sign_up_allowed` asks sign-up and `invitations_create_accounts`.
- `judge_account_deletion` (`features/teams/account_deletion.rs`) decides about each team, and `delete_account_with_teams` of both adapters does it in one transaction; in PostgreSQL it locks the teams in the order of their ids and starts again when they changed meanwhile.
- `AppError::LastOwnerOfTeams` answers 409 `last_owner` with the teams' names.
- Let the server tests on PostgreSQL and the `rust` job on Ubuntu of `3beade6d` run to their end before your first push, and write in the meantime.
- `live-server` part 7 runs `cargo` in its own worktree at the same time: look with `pgrep -x cargo` first.
- Begin with the check runs of `3beade6d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/users/`, `features/invitations/`, `features/teams/account_deletion.rs`, `features/accounts/`, both adapters' `invitations.rs` and `account_deletion.rs`, `features/audit/`, `crates/dbtablesketch-server/tests/instance_invitations.rs`, `account_deletion_by_admin.rs`.

1. **`InvitationTarget::Instance`**: `POST /api/instance/invitations` with `email` answers as TM-01.2, `GET` lists the pending ones, `DELETE .../{invitation_id}` revokes. It is open while its maker is an admin who is not suspended. `POST /api/invitations/read` answers `kind: "instance"` without a name of anything but the inviter.
2. **Making the account** with it works whatever the two settings say, gives the role `member` and uses the invitation up in the same transaction (D2): two requests at once make one account.
3. **What a deletion would do**: `GET /api/instance/users/{user_id}/deletion` answers the number of personal diagrams, the number of teams that go with the account, and each team that needs a new owner with its id, name and the other members' ids and names.
4. **`DELETE /api/instance/users/{user_id}`** with `confirmation` (the email, as AC-02.2 compares it) and `new_owners` (team id to user id). Each new owner is a member of that team now, else 422; a team without one answers 409 `last_owner` and nothing is deleted. The admin may be named only where they are a member already, which the same check gives. The last admin's rule of part 1 applies, and one's own account goes through `DELETE /api/account`: here it answers 409.
5. **Events**: the invitation made and revoked, the account deleted by whom, `member_role_changed` in the log of each team that got an owner, and those that `account_deletion` writes already.

## Steps

1. `git pull` on `feat/user-management`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-10.2 and SV-10.5 have Rust tests on both databases, with a member who leaves a team between the two requests.
- A test that makes the deletion fail at its end finds everything as it was (AC-02.3's test, for the admin's way).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The answer of 3 holds nothing of a team that needs no new owner but the number.
- The test of TM-03.7 passes unchanged.
- Tick this part in README Status and rewrite README Handoff.
