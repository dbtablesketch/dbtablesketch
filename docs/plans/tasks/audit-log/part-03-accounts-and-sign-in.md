# Part 3: Events of accounts

## Goal

A stolen or guessed account leaves a trace the admin can read.

## Read first

1. This plan's README and part 2's Handoff.
2. D25 in `docs/plans/04-decisions.md`, The audit log, and the three rights matrices of D24.
3. SV-12 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. SV-04.3, SV-04.11 and SV-04.15 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `SessionService::sign_in` (`features/auth/session_service.rs`) finds the account, checks the password and calls `start_session`, which calls `SessionRepository::create_session`; setup and sign-up start their session through it too.
- `AccountService::change_password` stores the hash and ends the other sessions in two calls; `reset_password.rs` (the operator's command, run by `main.rs`) does the same. The reset by mail is one transaction, `PasswordResetRepository::use_reset`.
- `update_profile` changes name and email; `delete_account` is `delete_account_with_teams` in both adapters.
- The limiter of failed sign-ins refuses before the password is checked, so the number of events that can be made is bounded by it.
- The answer to part 2's question: yes. A guest who deletes their account writes `diagram_guest_left` in the log of each team with a diagram they had a grant on, in the transaction of the deletion (D6 covers whoever came and went). Record it in Decisions.
- No Rust test of this task has run to an end on SQLite yet. Let the run of part 2's commit finish its `rust` job before your first push, and fix what it finds first; write in the meantime.
- `live-server` part 4 runs `cargo` in its own worktree at the same time: look with `pgrep -x cargo` first.
- Begin with the check runs of `e6e17b23`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/auth/`, `accounts/`, `password_reset/`, their ports and both adapters, `crates/dbtablesketch-server/src/main.rs` where the command needs it, `crates/dbtablesketch-server/tests/audit_events_of_accounts.rs`.

1. **Sign-in** with its way (`password`), in the transaction that stores the session. **A failed one** to an existing account as D8 says; an unknown email writes nothing and logs nothing new. A sign-in the limiter refuses writes none.
2. **Sign out everywhere**; plain sign out writes none.
3. **A changed password** (by the person), **a reset one** (by mail, by the operator), **a changed email**: the event is in the transaction that stores it. Where storing the hash and ending the sessions are two transactions today, make them one. A changed name writes none.
4. **The operator's `reset-password`** writes its event without a person and without a client address, with the way `command`.
5. **An account made or deleted** (D7), with the way it was made. Deleting leaves no name or email in the table; the team events of part 1 go along.
6. **The list of requests in `tests/common/`** gets these, so SV-12.3's and SV-12.4's tests cover them.

## Steps

1. `git pull` on `feat/audit-log`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each kind has its Rust test on both databases, with the client address behind a proxy that is trusted and one that is not.
- A test holds the database's writer and shows that a failed sign-in to an existing account is answered all the same (D8).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The answers and cookies of sign-in, sign-up and reset are as before; the existing tests pass unchanged but for new arguments.
- Tick this part in README Status and rewrite README Handoff.
