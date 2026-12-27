# Part 4: Notifications on the server

## Goal

People hear what others did for them, and stop it whenever they like.

## Read first

1. This plan's README and part 3's Handoff.
2. D25 in `docs/plans/04-decisions.md`, Email (Notifications).
3. AC-06 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. RFC 8058 (one-click unsubscribe), with `curl`.
5. The files the Code section names.

## Known facts

- `discussions-live-and-mails` adds a mention and an answer later (DS-09): a kind is an entry in a registry, not a branch in a `match`.
- A grant is made in `features/access/grants/`, an invitation accepted in `features/invitations/`, both in a transaction that gives back who and what.
- `refuse_cross_origin_requests` (`features/auth/guards.rs`) refuses writes from another origin; a mail service sends the one-click `POST` with neither cookie nor `Origin`.
- `infrastructure/instance_key.rs` has the instance key, which encrypts the SMTP password.
- `diagram_levels_sql!` gives the levels of a person on a diagram.
- From part 1: a mail that waits for another try when its invitation is sent again, revoked or accepted still goes out, with a link that answers 404. Once a mail can be made at its turn, let an invitation's mail be dropped then when its token is no longer the invitation's, with a test.
- The adviser reads part 3's code while you work and sends what it finds into this tab.
- No run has shown the tests of parts 1 to 3 on both databases, nor part 2's browser tests, since each push took the place of the run before. Let the run on the commit below finish as far as you can before your first push, and fix what failed first.
- The next free migration number is 0018. `live-code` (#1174) and soon `discussions-server` run beside this task: look at `develop` and the open pull requests again before you push a migration.
- Begin with the check runs of `91b21427`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/notifications/` (new: `kind.rs`, `service.rs`, `repository.rs`, `unsubscribe_token.rs`, `handlers.rs`, `routes.rs`, `dto.rs`), `crates/dbtablesketch-server/src/features/email/` (a mail made at its turn, headers of a mail), the two places that notify, a migration, `crates/dbtablesketch-server/tests/notifications.rs`, `crates/dbtablesketch-server/tests/unsubscribe.rs`.

1. **The registry** with `diagram_shared` and `invitation_accepted`: name, whether it is on by default, its mail. The table holds only what a person changed.
2. **Notifying** comes after the transaction and hands ids to the queue. At its turn the mail is made: address confirmed, not suspended, kind on, level still there; else it is dropped without a word in the log but its kind.
3. **Nobody hears of what they did themself.** A changed level is no new grant; decide what raising one does, and record it.
4. **`GET` and `PUT /api/account/notifications`** for the switches.
5. **The unsubscribe token** (D3): made and checked in one file, with tests that a changed byte, another kind or another account's token does nothing.
6. **`POST /api/unsubscribe`** with the token in the body for the page, and the one-click address of RFC 8058, which has to have the token in it: it is no secret worth more than its one switch, but keep it out of the log as share ids are (`logging.rs`).

## Steps

1. `git pull` on `feat/email-notifications`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AC-06.3, AC-06.4, AC-06.5's server half and AC-06.6's `POST` and headers have Rust tests on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A test compares the registry with the switches the API answers.
- Tick this part in README Status and rewrite README Handoff.
