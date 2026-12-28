# Part 3: Confirmed addresses and security notices

## Goal

The server knows which addresses are their account's, and nobody loses an account without hearing of it.

## Read first

1. This plan's README and part 2's Handoff.
2. D25 in `docs/plans/04-decisions.md`, Email (Confirmed addresses).
3. AC-06 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. AC-05.5 beside it.
5. The files the Code section names.

## Known facts

- `users.email_confirmed_at` is there since migration 0013; a password reset sets it. `password_resets` has one row for a person and the `email` its link went to.
- `password_reset/requests.rs` counts mails in memory and looks accounts up after the answer.
- The place for the notice after a reset is behind `use_reset` in `password_reset/service.rs`. The password also changes in the settings (AC-01.6), and the operator's `dbtablesketch reset-password` runs without the server, so it sends nothing.
- The address changes in the settings (AC-01.5).
- The adviser reads part 2's code while you work and sends what it finds into this tab.
- The next free migration number is 0017. `discussions-server` starts soon beside this task and brings a migration too: look at `develop` and the open pull requests again before you push yours.
- Begin with the check runs of `a1bc470a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/email_confirmation/` (new, as `password_reset/`), `crates/dbtablesketch-server/src/features/email/mail_text.rs`, `crates/dbtablesketch-server/src/features/accounts/`, `crates/dbtablesketch-server/src/features/password_reset/service.rs`, a migration, `crates/dbtablesketch-server/tests/email_confirmation.rs`, `crates/dbtablesketch-server/tests/account_notices.rs`.

1. **Send confirmation**: for the signed-in account, 409 `email_not_configured` while email is off, at most 3 an hour; the token works 24 hours and once, and a newer one replaces it.
2. **Confirming** needs a session: 404 `confirmation_not_found` for another account, another address, a used, old or unknown token, byte for byte the same.
3. **The account's own answer** says whether the address is confirmed; nobody else's answer does.
4. **A changed address** is unconfirmed and voids open confirmation and reset links, in the same transaction.
5. **The notices**: password changed, password reset, address changed (to the old one), each after its transaction, to unconfirmed addresses too, without a token. A kind for a provider comes with `single-sign-on`.

## Steps

1. `git pull` on `feat/email-notifications`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AC-06.1, AC-06.2, AC-06.7 without the provider and AC-05.5's notice have Rust tests on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A refused change sends no notice.
- Tick this part in README Status and rewrite README Handoff.
