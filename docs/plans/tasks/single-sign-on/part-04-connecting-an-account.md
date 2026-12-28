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
- Every push so far cancelled the run before it, so no Rust, PostgreSQL or server e2e job has finished on this branch. For this part that goes before the rule about not waiting: do not push before the run of `5c2a901b` has ended, read all of it, and fix what failed first. Work on meanwhile, with local commits.
- No API path but health and setup answers before the first admin exists (`auth/guards.rs`, `setup_required`). A provider from the environment with `sso_creates_accounts` on would else make a member and lock the setup for good: add a test that `start` (both methods) and `callback` answer `setup_required` there and make nobody.
- What is refused while connecting or signing in again leads back to `/settings/account?error=<code>` (or to the page that asked), not to `/login`: the person is signed in. The session stays as it is, also after a success: connecting starts no new one.
- The callback of a connecting attempt needs all three: the attempt's cookie, the session it was started from still working, and that session's account not suspended. Test each alone.
- An account has at most one identity of an issuer (a unique index). Connecting a second one must have an answer of its own and not a 500. After the admin has set another issuer an account can have an identity of the old one: Disconnect and `last_sign_in_method` are about the provider in use, and an old identity is no way to sign in.
- Two requests at once must not take the last way to sign in away (disconnecting while the password is being removed is not possible today, but disconnecting twice, or while a first password is stored, is): judge it in the transaction.
- `max_age` obliges the provider to send `auth_time`, and some do not. When it is there and older than 5 minutes, refuse; when it is missing, the way there and back just now counts, as this plan says. Record that with its reason. An `auth_time` in the future counts only within a minute.
- The mark of having signed in again belongs to the one session, is only good for an account without a password, and ends when that session does. Decide and record whether one action uses it up.
- Decide and record what Disconnect does to the sessions that the provider started, this one included. Whatever ends a session has to reach live connections as sign-out does: name it in Handoff for `live-editor` (#1213).
- Begin with the check runs of `5c2a901b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
