# Part 5: Teams from a claim

## Goal

A team fills itself from the provider's groups and loses nobody who was invited.

## Read first

1. This plan's README and part 4's Handoff.
2. TM-10, TM-01.7, TM-02.4 and TM-08.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SV-12.2 in `docs/plans/acceptance/07-platform.md`.
4. The files the Code section names.

## Known facts

- TM-01.7 names what ends with a membership; the team repository has it as one transaction.
- Changing the role and removing a member are routes with rows in the team's table of rights; `managed_by_provider` is a new refusal there.
- `password_sign_in` is in the settings since part 1 and does nothing yet.
- As in part 4, do not push before the run of `9a439cf0` has ended and is read whole, Windows and PostgreSQL too: the last whole run found a real fault. Work on meanwhile with local commits.
- Close what part 4 left: a sign-in that found its account just before a disconnect must not start a session after it. The memberships go into the transaction that stores the session anyway: lock the person there as `lock_person` does, look once more that this identity is still theirs, and answer as for an unconnected one if not. Test it with a transaction held open. The first session of a joined account goes the same way.
- Lock in one order: `lock_person` first and then the team's rows, and compare with what removing a member, deleting a team and deleting an account lock. With two sign-ins of one person at once, and a sign-in beside a removal by an owner, nothing may stop each other on PostgreSQL.
- Decided by the adviser: Disconnect ends the memberships that came from the provider, in its transaction, with their team events. Reason: nothing would ever take them away again, and the account has shown nothing to the provider since. Memberships by hand stay. `POST .../disconnect` answers as before; say in Handoff for part 7 that the dialog has to name the teams, and give the page what it needs for that.
- The last owner: the claim never gives `owner` unless TM-10 says so, and whatever ends a membership here keeps TM-01's rule that a team has an owner. Test a person whose claim is gone and who is the only owner by hand.
- A claim named by the admin that is missing in the token is not the same as one that cannot be read: read TM-10.3 to TM-10.5 for what each does, and test a missing claim, an empty list, a text, a list with a number in it, and Azure's `_claim_names` in place of the groups.
- With `password_sign_in` off: `create_member` for public sign-up and for invitations makes no account with a password; a reset sends `NoPasswordMail`; an unknown email, a member and a member without a password get one body in the same time. Instance admins get in by password also when the provider is down. Turning the provider off, or removing its issuer, while `password_sign_in` is off must be refused or turn it on again: nobody may be locked out by one save. Look at settings from the environment for the same.
- Write down each place where a membership or a session ends, for the calls of `access_changes.tell(...)` once `live-editor` (#1213) is merged: `AccessChange::OfPerson(user_id)` or `OfSession(token_hash)`, once, after the transaction. A new `AuditKind` has to be sorted into `can_change_access` in its `tests/live_access.rs`.
- Begin with the check runs of `9a439cf0`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/single_sign_on/claims.rs`, `team_memberships.rs` (new), `crates/dbtablesketch-server/src/features/teams/`, their SQL for both databases, `crates/dbtablesketch-server/src/features/auth/` (sign-in, sign-up), `crates/dbtablesketch-server/src/features/password_reset/`, `crates/dbtablesketch-server/tests/single_sign_on_teams.rs`, `crates/dbtablesketch-server/tests/password_sign_in_off.rs` (new).

1. **The values of a team**: list, add and remove, for owners and admins; `invalid_role`; 404 for an instance admin who is not in the team; nothing there without a claim named.
2. **At each sign-in**: add with the highest matching role, change the role, end what no value holds any more, all in the transaction of the session. By hand stays by hand.
3. **A claim that cannot be read** changes nothing and logs a warning without the claim.
4. **`managed_by_provider`**, making an owner of such a member, and leaving.
5. **Team events** for each change, with the provider as the way.
6. **Password sign-in off**: sign-in, sign-up and reset for everybody but instance admins; turning it off needs a provider; the number of people without an identity for the dialog.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-10.2 to TM-10.5, TM-08.8 and SV-12.2 have their Rust tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With password sign-in off an instance admin still gets in when the provider is down (a test).
- Tick this part in README Status and rewrite README Handoff.
