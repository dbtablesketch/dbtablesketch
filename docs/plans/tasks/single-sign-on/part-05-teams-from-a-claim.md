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
