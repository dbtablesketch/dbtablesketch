# Part 1: Accounts, suspending and admins

## Goal

An admin sees who has an account and can lock somebody out at once, and an instance never loses its last admin.

## Read first

1. This plan's README.
2. SV-10 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. D24 in `docs/plans/04-decisions.md`, row C2 and Invitations.
4. TM-01.6 in `docs/plans/acceptance/05-sharing-teams.md`, AC-02.5 in `02-diagrams-and-storage.md`, SV-04.3 in `07-platform.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `users` has `suspended_at` and `last_sign_in_at` since migration 0012 and nothing writes them. Reset links and invitations look at `suspended_at` already (`password_reset_sql.rs`, `invitation.rs`).
- `SessionService::sign_in` checks the password on a thread for blocking work and then calls `SessionRepository::create_session` with a `SignInAttempt`; a session that starts with a new account comes without one.
- `AccountService::delete_account` refuses every admin today (`LastAdmin`); `require_admin` (`features/instance/service.rs`) reads the role of the signed-in user, from the start of the request.
- The cursor, the filter checks and the page of 50 of the audit log (`features/audit/cursor.rs`, `filter.rs`, `service.rs`) are the pattern for a list with a cursor. SQLite's `lower` knows only the letters of ASCII.
- The live connection asks every 30 seconds whether the session works, so suspending ends it too.

## Code

Files: `crates/dbtablesketch-server/src/features/users/` (new: `routes.rs`, `handlers.rs`, `service.rs`, `repository.rs`, `dto.rs`, `admin_count.rs` for the pure rule), `crates/dbtablesketch-server/src/infrastructure/db/user_list_sql.rs` and both adapters' `users.rs`, `features/instance/route_rules.rs`, `features/audit/kind.rs`, `features/auth/session_service.rs`, `features/accounts/account_service.rs`, `crates/dbtablesketch-server/tests/user_list.rs`, `user_suspension.rs`, `instance_admins.rs`.

1. **`GET /api/instance/users`** with `cursor` and `search`: 50 at a time by name, the search over name and email without case, for letters outside ASCII too on both databases; `id`, `name`, `email`, `role`, `suspended`, `created_at`, `last_sign_in_at`. Find an order both databases agree on and record it.
2. **`last_sign_in_at`** is set in the transaction that stores a session, also the first one of a new account.
3. **`PUT` and `DELETE /api/instance/users/{user_id}/suspension`**: suspending sets the time and deletes the sessions in one transaction; doing it again changes nothing and writes no event. An unknown id answers 404.
4. **Signing in to a suspended account**: with the right password 403 `account_suspended`, with a wrong one SV-04.3's 401 byte for byte, in the same time. No session, and the limiter counts as before. Decide which event it writes, and record it. No other way in may be left: a session made at the same moment, a reset link, a sign-up with an invitation.
5. **`PUT /api/instance/users/{user_id}/role`** with `admin` or `member`. The rule of the last admin who is not suspended is one pure function that demoting, suspending and deleting use; in PostgreSQL a lock makes two of these writes run one after the other.
6. **Deleting one's own account** as an admin works while another admin who is not suspended is there, by the same rule (AC-02.5).
7. **TM-01.6**: the test of the refused invitations gets the suspended inviter, for a team and a diagram.

## Steps

1. `git pull` on `feat/user-management`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-10.1, SV-10.3 and SV-10.4 have Rust tests on both databases, the last with two admins who demote each other, and who suspend each other, at the same moment.
- TM-01.6's test has all its cases.
- The tests over the instance's route table send the new lines.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every request of the feature answers 401 and 403 as SV-10.1 says and changes nothing.
- The time of the list with 10,000 accounts and a search stands in Handoff.
- Tick this part in README Status and rewrite README Handoff.
