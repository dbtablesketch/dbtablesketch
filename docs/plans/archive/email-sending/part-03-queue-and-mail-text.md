# Part 3: The queue and the mail's text

## Goal

No request waits for a mail server, and no name a person chose can change a mail.

## Read first

1. This plan's README and part 2's Handoff.
2. SV-11 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. Secrets of the instance and Email in D25 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- `features/update_check/daily_check.rs` is the one task that runs in the background today; `Clock` is the port for the time.
- The docs page `docs/wiki/self-hosting/configuration.md` has the rows of `DBTABLESKETCH_SECRET_KEY` and `DBTABLESKETCH_SMTP_*` since part 2; a new setting always needs its row there.
- Begin with the check runs of the branch's newest commit (the handover after `c8b49e1e`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/email/mail_queue.rs`, `mail_text.rs`, `crates/dbtablesketch-server/src/main.rs`, `crates/dbtablesketch-server/tests/email_queue.rs`.

1. **The queue** in memory, 1000 mails; a full queue drops the newest with a warning that names the kind of mail only.
2. **Retries** after 1, 5 and 15 minutes for a temporary failure or no connection; none after a 5xx reply. A waiting mail must not hold up the others.
3. **Email turned off** or changed while mails wait: the settings are read when a mail is sent, and with email off the waiting ones are dropped.
4. **A mail** is a type for each kind, from which both the text and the HTML part are made; names are escaped in HTML, line breaks taken out of headers, no image, font or style from a server.
5. **A test over every kind** goes through one list, so a kind that is added later is tested without a new test.

## Steps

1. `git pull` on `feat/email-sending`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-11.6 has a test with a fake clock and a server that never answers; SV-11.7 has its test over every kind of mail.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Stopping the server does not wait for the queue.
- Tick this part in README Status and rewrite README Handoff.
