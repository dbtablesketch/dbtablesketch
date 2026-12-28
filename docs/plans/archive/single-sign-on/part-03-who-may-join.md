# Part 3: Who may join

## Goal

A sign-in makes an account only where the admin or an invitation allows it.

## Read first

1. This plan's README and part 2's Handoff.
2. TM-08.4, TM-08.5 and TM-01.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. AC-05.2, AC-05.3 and AC-01.3 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/auth/sign_up_service.rs` makes accounts for sign-up and invitations; `email_taken` must never be told to somebody who comes from the provider.
- `email_confirmed_at` came with migration 0017.
- `crates/dbtablesketch-server/src/features/password_reset/` looks the account up after the answer; an account without a password gets a mail that names the provider.
- Whoever may not join and whoever has an account that is not connected get one body, byte for byte.
- An invitation's token travels only in the bodies of `POST /api/invitations/...` and in the fragment of the link, so it must not get into the address of `GET /api/auth/oidc/start` (history, proxies' logs). Add a way to start with it in a body, for example a `POST` of a form on `/invite` that answers the same 303, under the same check of the origin as every write, and record the choice. Keep only its hash in the attempt.
- Look the invitation up again when the browser comes back, in the transaction that makes the account: it may have been revoked, used or have expired in the ten minutes, and its right to make accounts (`invitations_create_accounts`, TM-01.5) may have been turned off.
- The required claim goes before the lookup of the identity, so that a suspended or connected person without it gets the same `no_account` as a stranger, and no event names them.
- `email_verified` counts only as the JSON value `true` (some providers send the text `"true"`: decide, record it, and test it). An email from the claims goes through the same reading and bounds as one from sign-up; a name from the claims too, with a fallback when it is empty or too long.
- An account made by the provider signs its session in with `SignedInWith::Provider` and its hours, never with `start_session`, which is for passwords and renews for 30 days.
- The dummy hash for an account without a password is in `SessionService::sign_in` already: test it, do not build it again. Look at every other reader of `password_hash` (`account_service.rs`, `reset_password.rs`, deleting an account) for what a missing one does there; asking for a new sign-in instead is part 4's.
- The comment above `sign_in_attempts` in both files of migration 0020 has a line far beyond the others: wrap it when you add the invitation's column.
- Begin with the check runs of `23b79a74`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/single_sign_on/joining.rs` (new), `sign_in_service.rs`, `crates/dbtablesketch-server/src/features/invitations/`, `crates/dbtablesketch-server/src/features/password_reset/`, `crates/dbtablesketch-server/src/features/email/mail_text.rs`, `crates/dbtablesketch-server/src/features/accounts/` (the password that may be missing), `crates/dbtablesketch-server/tests/single_sign_on_joining.rs` (new), `tests/password_reset.rs`.

1. **The required claim** first, at every sign-in, a connected identity's too. The claim can be a text or a list of texts.
2. **`sso_creates_accounts`**: role `member`, no password, the name from the claims or the part of the email before the `@`, confirmed only with `email_verified` true. Without a usable email: `no_account`.
3. **An invitation**: the attempt keeps the invitation's token hash from `/invite`; the email has to be the invited one, else `invitation_email_mismatch`; TM-01.5's rules for closed sign-up stay. The account and the membership are made in one transaction.
4. **The same moment**: two first sign-ins of one identity make one account; an email that somebody signs up with meanwhile gives `no_account`.
5. **No password**: signing in with one answers as a wrong password does, in the same time (the dummy hash); reset sends the other mail; `dbtablesketch reset-password` gives one.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-08.4, TM-08.5, AC-05.2 and AC-05.3 have their Rust tests, the equal bodies compared as bytes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path from an unconnected identity to an existing account is left: read each query of this part once for that.
- Tick this part in README Status and rewrite README Handoff.
