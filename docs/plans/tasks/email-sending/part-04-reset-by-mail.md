# Part 4: Reset by mail

## Goal

A person gets a new password by mail, and nobody learns who has an account.

## Read first

1. This plan's README and part 3's Handoff.
2. AC-05 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The bullet Password reset in D25 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- `features/accounts/reset_password.rs` applies the password rule, stores the hash and ends every session: the new route uses it and does not repeat it.
- `features/auth/sign_in_limit.rs` is the pattern for a limit in memory, `client_address.rs` gives the address.
- `users.suspended_at` came with `0012_teams.sql`; `email_confirmed_at` is not there yet.
- `people-and-guests` is in the server too (its parts 3 to 5) while part 4 runs, so look with `pgrep -x cargo` before each `cargo` command and wait for the other one. This task takes migration 0013; that one makes none.
- Begin with the check runs of `24ed84ef`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/migrations/sqlite/` and `postgres/` (the next free number), `crates/dbtablesketch-server/src/features/password_reset/`, `crates/dbtablesketch-server/src/infrastructure/db/`, `crates/dbtablesketch-server/tests/password_reset.rs`.

1. **The migration**: `password_resets` (one row for a user, `token_hash`, `expires_at`; goes with the user) and `users.email_confirmed_at`.
2. **`POST /api/auth/password-reset`**: checks that email is on (409 `email_not_configured`), then the limit of the client address, hands the address to a background task and answers 202. The account is looked up only there.
3. **The task**: at most 3 mails to an address in an hour, counted in memory; the link starts with the public URL; nothing for an unknown address or a suspended account.
4. **`PUT /api/auth/password-reset`** with token and password: taking the token and storing the hash is one transaction, so of two requests one wins; the password rule is checked before the token is spent. It sets `email_confirmed_at`, ends every session and signs nobody in.
5. **The same 404** `reset_link_not_found`, byte for byte, for every token that does not work.

## Steps

1. `git pull` on `feat/email-sending`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AC-05.2, AC-05.3 (but for accounts without a password), AC-05.4 and AC-05.6 have Rust tests on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The background tasks waiting for a lookup have an upper bound.
- Tick this part in README Status and rewrite README Handoff.
