# Part 2: Sending a mail

## Goal

The server sends one mail safely, and an admin learns what is wrong with the settings.

## Read first

1. This plan's README and part 1's Handoff.
2. SV-11 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `infrastructure/github_releases.rs` reads the system's CA roots; `tests/postgres_tls.rs` shows how this repository tests a TLS connection.
- Another task runs beside this one since 2026-12-27: `people-and-guests` (`feat/people-and-guests`), in the browser for its first two parts, then in the server. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours. Keep changes in shared files small (`state.rs`, `routes.rs`, `tests/guards.rs`, `i18n/en.ts`, `performance-budgets.json`).
- Begin with the check runs of the branch's newest commit (the handover after `f5a08bfe`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-server/src/features/email/mail_sender.rs` (the port), `crates/dbtablesketch-server/src/infrastructure/smtp_sender.rs`, `crates/dbtablesketch-server/src/features/email/`, `crates/dbtablesketch-server/tests/common/fake_smtp_server.rs`, `crates/dbtablesketch-server/tests/email_sending.rs`.

1. **The port** `MailSender` with one method that sends a mail with given settings, so services are tested without SMTP.
2. **The fake server** on a free local port: plain, STARTTLS and TLS, keeps mails and sign-ins, and can offer no STARTTLS, answer 4xx or 5xx, show a wrong certificate or never answer. Its CA is given to the sender by the test, never by a setting that turns checks off.
3. **The sender**: `starttls` requires it (never "if offered"), certificates are checked.
4. **`POST /api/instance/email/test`**: to the admin's own address with the saved settings, 200 or 502 `email_failed` with the step and the reply; 10 seconds in all. A body with another address changes nothing.

## Steps

1. `git pull` on `feat/email-sending`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SV-11.4, SV-11.5 and SV-11.8 have Rust tests over all three kinds of connection.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The mail server's reply is shortened and shown as text; it is checked not to repeat the password.
- Tick this part in README Status and rewrite README Handoff.
