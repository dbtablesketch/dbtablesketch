# Part 4: Connecting an account

## Goal

A person ties their account to the provider and unties it, and an account without a password can do what asks for one.

## Read first

1. This plan's README and part 3's Handoff.
2. TM-08.6 and TM-08.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. AC-01.5 to AC-01.7, AC-02.2 and AC-06.7 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
4. The files the Code section names.

## Known facts

- `check_current_password` in `crates/dbtablesketch-server/src/features/accounts/account_service.rs` is the one place that asks for the password: changing the email or the password, and deleting the account.
- `crates/dbtablesketch-server/src/features/accounts/security_notices.rs` sends AC-06.7's notices; a new one is a variant of `AccountChange`.
- The email settings and other admin actions that ask for a password: `grep -rn current_password` finds them.

## Code

Files: `crates/dbtablesketch-server/src/features/single_sign_on/` (`connecting.rs`, `handlers.rs`, `routes.rs`), `crates/dbtablesketch-server/src/features/accounts/`, `crates/dbtablesketch-server/src/features/email/mail_text.rs`, `crates/dbtablesketch-server/src/features/audit/event.rs`, `crates/dbtablesketch-server/tests/single_sign_on_connecting.rs` (new), `tests/account_notices.rs`.

1. **Connect**: a `POST` with the password makes an attempt that is tied to the session; the callback connects only when the same session is still there. `identity_in_use` for one that another account has.
2. **Disconnect**: with the password; `last_sign_in_method` without one.
3. **Signing in again**: an attempt of the kind "again" with `prompt=login` and `max_age=0`; the callback checks `auth_time` when it is there, and the same identity, and marks the session for 5 minutes. `check_current_password` takes that in place of the password for an account that has none, and only for it; else 403 `sign_in_again`.
4. **A password for an account without one**: setting the first asks for signing in again.
5. **Sign out there**: when the provider has an `end_session_endpoint`, sign-out answers with its address, without the ID token when that is not kept; decide and record.
6. **Notices and events** for connected and disconnected.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-08.6, TM-08.9 and AC-06.7 have their Rust tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- An attempt to connect cannot be used to sign in, and the other way round (a test for each kind).
- Tick this part in README Status and rewrite README Handoff.
