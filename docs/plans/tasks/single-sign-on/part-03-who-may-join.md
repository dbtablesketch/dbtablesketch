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
