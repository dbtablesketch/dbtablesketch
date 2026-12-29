# Part 6: Mails

## Goal

Whoever is away hears of it once, and whoever has read it does not.

## Read first

1. This plan's README and part 5's Handoff.
2. DS-09 and AC-06 in the acceptance files.
3. D27 in `docs/plans/04-decisions.md`, Mails.
4. The files the Code section names.

## Known facts

- A kind is a type that implements `Notification` (`crates/dbtablesketch-server/src/features/notifications/kind.rs`), an entry in `NOTIFICATION_KINDS` and a mail in `features/email/mail_text.rs` with `unsubscribe_links`. `mail_text` is asked at the mail's turn and again before each try, and `None` drops it.
- `MailQueue` (`crates/dbtablesketch-server/src/features/email/mail_queue.rs`) has a `Timer` that tests replace, no wait before the first try, and `MailOutcomeReceiver` for what became of a mail.
- Several answers can wait at the same time for one person and thread: the first that is made claims the thread (`reply_mailed_at`), and its own later tries must still find it theirs. When it is not sent in the end the claim goes back.
- `reply_mailed_at` belongs to `discussion_reads`, whose row may not exist yet; both ways of reading set it null.
- Whether an answer of one's own marks the thread as read is in `discussion_sql.rs`: look before the rule is written.
- The address of a thread is the diagram's with `?discussion=<thread id>`; a person who is not signed in comes there after the sign-in.
- For part 6, from the adviser: hold your first push until js, server e2e, both Rust jobs and server tests (PostgreSQL 15) have ended on `3d15ff19`; the tests of the mentions in the field first run there.
- TM-08.9 was flaky in two runs although develop has its repair: look at the first try's error in the log of `7012ec9c`, and mend the test when the cause is plain; else write here what it was.
- Begin with the check runs of `3d15ff19`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/notifications/` (`discussion_mention.rs`, `discussion_reply.rs` new, `kind.rs`, `mail_at_its_turn.rs`, `service.rs`), `crates/dbtablesketch-server/src/features/email/` (`mail_queue.rs`, `mail_text.rs`), `crates/dbtablesketch-server/src/features/discussions/` (`hearers.rs` new, `service.rs`, `repository.rs`), `crates/dbtablesketch-server/tests/discussion_mails.rs`, `crates/dbtablesketch-server/tests/discussion_mails_waiting.rs` (new), `docs/plans/06-data-model.md`.

1. **`hearers.rs`**: from a stored message the people of DS-09.4, each with one kind, never its author.
2. **`notify_after(notification, wait)`** with the limit of those that wait from the plan's Decisions.
3. **At its turn**: the message is there, unread by the person, their level is not none, and for an answer the claim is theirs.
4. **The mail**: who, the diagram, the kind and the link, in both parts; nothing of the message and no object's name.
5. **Tests with a fake clock** for each case of DS-09.4 and DS-09.6: read before and after two minutes, deleted, changed with a new mention, three answers in a minute, an answer after reading, a mail server that fails first, email off, 1,001 waiting mails and a password reset beside them.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/discussion_mails.rs` and `tests/discussion_mails_waiting.rs` name DS-09.4 to DS-09.6 and pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No log line of a mail names a person, a diagram or a thread.
- Tick this part in README Status and rewrite README Handoff.
