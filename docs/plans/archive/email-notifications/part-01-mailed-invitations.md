# Part 1: Mailed invitations

## Goal

An invitation reaches the person without anybody copying a link, and works without the mail too.

## Read first

1. This plan's README.
2. D25 in `docs/plans/04-decisions.md`, Email.
3. TM-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. SV-11.6 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `MailQueueService::enqueue(mail)` returns at once and tells nobody what became of the mail: `Delivery::run` knows. A full queue drops the newest.
- `MailKind` in `mail_text.rs` makes the text and HTML of a mail; `Mail::new(address, kind)`.
- `InvitationService` has `invite_to_team`, `invite_to_diagram` and `invite_to_instance`; each answer has the link from `AppUrl`, which can come from the request's `Host` when no public URL is set. Email is never on without a public URL.
- The invitations are in the table `invitations`; `06-data-model.md` already names `email_status` (`queued`, `sent`, `not_sent`). A list never has the token.
- An invitation is judged and stored in one transaction with its audit event.

## Code

Files: `crates/dbtablesketch-server/src/features/email/mail_queue.rs`, `mail_text.rs`, `crates/dbtablesketch-server/src/features/invitations/` (`service.rs`, `dto.rs`, `handlers.rs`, `repository.rs`, `routes.rs`, `mail_limits.rs` new), both adapters, a migration, the route tables, `crates/dbtablesketch-server/tests/invitation_mails.rs`.

1. **The migration**: `invitations.email_status`, null for those made before it.
2. **The queue tells** what became of a mail: a callback or a small port that is told `sent` or `not_sent` once, also when the queue is full or email was turned off meanwhile. Nothing else in it changes.
3. **Making an invitation** takes `send_email` (true when it is not there) and answers `email_status`: `queued` or `not_sent`. The status does not depend on whether the address has an account.
4. **The limits** of TM-09.5, counted in memory for each inviter and each address; beyond them the invitation is made and `not_sent`.
5. **Three mails**: to a team with the role, to a diagram with the level and without its team, to the instance; each with the inviter, until when it works and the link.
6. **Send again**: a route for each of the three lists that gives the invitation a new token and time, sends it and answers the new link; the old link answers TM-01.6's 404. It needs the right to invite and has its audit event as revoking and inviting do.
7. **At the start** of the server every `queued` becomes `not_sent`.

## Steps

1. `git pull` on `feat/email-notifications`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-09.1, TM-09.3, TM-09.4's server half, TM-09.5 and SV-11.6's invitation have Rust tests on both databases, with the fake mail sender and clock.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With a mail server that never answers, inviting answers 201 at once.
- Tick this part in README Status and rewrite README Handoff.
