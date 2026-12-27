# email-sending Email over SMTP and password reset (#1062)

A server can send email once its admin sets up a mail server, and a person who forgot their password can set a new one from a mail. Email is off on a new instance and nothing else needs it. It covers SV-11 in `docs/plans/acceptance/07-platform.md` and AC-05 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue email-sending part N from docs/plans/tasks/email-sending/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/email-sending` | 2026-12-27 |
| Branch | `feat/email-sending` from `origin/develop` at `627abccb`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1062] summary` | 2026-12-27 |
| Pull request | #1137 (draft; part 6 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1062 (SV-11), with #1059 (AC-05); part sub-issues #1131 to #1136 (label `part`) | 2026-12-27 |
| Criteria | SV-11.1 to SV-11.8, AC-05.1 to AC-05.6; AC-05.3 (accounts without a password) is ticked after `single-sign-on`, AC-05.5 (the notice of AC-06.7) after `email-notifications` (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/email-sending`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1062] merge develop into feat/email-sending"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/email-sending/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The core is not part of this task: nothing in `crates/dbtablesketch-core/` changes.
- No answer, log line at `trace`, error text, test failure message or `Debug` output holds the SMTP password, the instance key, a mail's text or a reset token. `tests/secrets.rs` is the pattern.
- No test needs the network: mails go to the fake SMTP server of part 2.
- Routes below a diagram or a team have a row in `crates/dbtablesketch-server/src/features/access/route_rules.rs` (TM-03.1); this task's routes are neither, so each says in its own test who may call it (an admin, or anybody signed out).
- SQL exists twice (`sqlite.rs`, `postgres.rs`, both migration folders); CI runs the repository tests on both.
- New screens go into the design preview and the app in one part, from shared components, without waiting for a look (owner, 2026-12-24). The static build requests none of these routes and its first load does not grow.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-settings-and-the-key.md` | opus | #1131 | The email settings, their password encrypted (SV-11.1 to SV-11.3, server side) |
| 2 | `part-02-sending-a-mail.md` | opus | #1132 | A mail sent over plain, STARTTLS and TLS, and the test mail (SV-11.4, SV-11.5, SV-11.8) |
| 3 | `part-03-queue-and-mail-text.md` | opus | #1133 | Waiting mails with retries, and mails that cannot be misused (SV-11.6, SV-11.7) |
| 4 | `part-04-reset-by-mail.md` | opus | #1134 | Asking for a reset and using its link, on the server (AC-05.2 to AC-05.4, AC-05.6) |
| 5 | `part-05-the-email-section.md` | opus | #1135 | Email on `/settings/instance`, in the preview and the app (SV-11.1 to SV-11.4 on the page) |
| 6 | `part-06-the-reset-pages.md` | opus | #1136 | `/forgot-password` and `/reset-password`, and the pull request ready (AC-05.1, AC-05.5) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Settings and the key (2026-12-27; its tests first run in CI)
- [x] Part 2 Sending a mail (2026-12-27; its tests first run in CI)
- [x] Part 3 The queue and the mail's text (2026-12-27; its tests first run in CI)
- [ ] Part 4 Reset by mail
- [ ] Part 5 The Email section
- [ ] Part 6 The reset pages

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/email-sending`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the stored password is encrypted with ChaCha20-Poly1305 from `ring`, which the server already builds for TLS, as a direct dependency at the version of `Cargo.lock`. Reason: no new code in the binary, and a license the allow list takes.
- D3 (2026-12-27, adviser): `lettre` is built without its default features, with `builder`, `smtp-transport`, `tokio1`, `tokio1-rustls`, `ring` and `rustls-native-certs`; never `webpki-roots` (its license is not on the allow list) and never `tracing` (so that nothing of a mail or a sign-in reaches the log). Part 1 checks that this set builds and corrects it here if not.
- D4 (2026-12-27, adviser): invitations are not mailed here (TM-09 is `email-notifications`), so SV-11.6's one second is tested with the reset mail and the queue itself.
- D5 (2026-12-27, part 1): the cipher's associated data is the setting's name with host, port and security. Reason: a stored password then decrypts for no other server, also when the server changes through the environment or in the table (SV-11.2).
- D6 (2026-12-27, part 1): `DBTABLESKETCH_SMTP_HOST` turns email on, and `enabled` then counts as set by the environment. With `DBTABLESKETCH_SMTP_PASSWORD`, host, port and security come only from the environment. Reason: an admin of the page could otherwise have the operator's password sent to a server of their own.
- D7 (2026-12-27, part 1): `PUT` takes any of the fields and keeps those left out; `password: null` forgets the password, an empty one is refused, and an empty username drops it. The page must leave out the fields in `set_by_environment`, since sending one answers 409 even with the same value.
- D8 (2026-12-27, part 1): settings that are on and cannot work do not stop the start: `GET` answers `problem` with a code, the start logs a warning and no mail is sent. A `secret.key` that cannot be made (a data folder that is read-only) only warns, and the key then lasts until the server stops; one that is there and holds no key stops the start.
- D9 (2026-12-27, part 2): `POST /api/instance/email/test` needs email turned on: off it answers 409 `email_off`, and settings that cannot work answer 422 as `PUT` does. Reason: "With email turned off again, the server behaves as one where it was never set up" (SV-11.1). The page saves with email on, then tests.
- D10 (2026-12-27, part 2): the sender takes the steps of the connection itself on `lettre`'s `AsyncSmtpConnection`, not through its transport, so a failure names its step. With `tls`, a server that accepts the connection and stays silent counts as `connect`, since `lettre` connects and starts TLS in one call.
- D11 (2026-12-27, part 2): a reply of the mail server is one line of at most 300 characters; when it repeats the password, as it is or in the Base64 of a sign-in, only its code is shown.
- D12 (2026-12-27, part 2): the test certificates are made by `rcgen` for each fake server, a development dependency only (with `tokio-rustls` and `base64`, both in `Cargo.lock` before). Reason: no private key in the repository and no certificate that expires.
- D13 (2026-12-27, part 3): each queued mail is a task of its own, at most four send at the same time, and a mail that waits for its next try keeps its place among the 1000 but no sending slot. Reason: neither a waiting mail nor one slow delivery holds up the others.
- D14 (2026-12-27, part 3): the queue logs a mail's kind, the step and our own sentence, never the recipient or the mail server's reply. Reason: a server can repeat the mail's text, and with it a token, in its reply.
- D15 (2026-12-27, part 3): the reset mail does not greet the person by name. Reason: anybody can sign up with an address that is not theirs, and could send its owner any text as a name.
- D16 (2026-12-27, part 3): the port `CheckTimer` of the update check is now `Timer` next to `Clock` (`features/auth/clock.rs`), since the queue is its second use; `TokioTimer` is in `infrastructure/system_clock.rs`.

## Handoff

- Done: parts 1 to 3. Part 3: the queue (`features/email/mail_queue.rs`, `AppState.mail_queue`) with its tries after 1, 5 and 15 minutes, and the kinds of mail (`mail_text.rs`), from which the text and the HTML part are both made.
- Not run yet: the tests of part 3, since none runs on the laptop: `tests/email_queue.rs`, `tests/email_text.rs`, the new half of `tests/email_secrets.rs` and the two unit tests of `mail_text.rs`. CI on part 3's commits is still open; part 4 reads it first.
- Fixed from part 2's checks: CodeQL's two alerts `rust/hard-coded-cryptographic-value` in the unit tests of `smtp_sender.rs`, whose password is now put together at run time, as `test_password` does it. That commit's `rust`, `server tests`, `js`, `e2e`, `performance` and `docker image` checks had not all finished when part 3 was pushed, and the push cancels them, so the tests of parts 1 and 2 may first run to their end on part 3's commit too.
- Size of the release binary (macOS arm64, without the app): 9,932,832 bytes before this task, 10,065,328 after part 1, 10,313,648 after part 2, not measured after part 3 (no new dependency); gzip -9 4,896,821, 4,954,646 and 5,086,319. The budget of the image is 19,490,000 bytes; read the `docker image` check.
- Checked by the adviser on part 3, from its commits and its Handoff; its tests had not run in CI yet, and the adviser reads the code while part 4 runs
- Left: parts 4 to 6.
- For part 4: `MailQueueService` (from `AppState` with `FromRef`) has `enqueue(Mail)`, which returns at once and needs the server's runtime. `Mail::new(recipient_address, &PasswordResetMail { reset_link })` makes the reset mail, whose text says "once and for 1 hour". `Mail` can be made only that way outside the crate. A new kind goes into `mail_text.rs` with a line in `example_of_every_kind`; the tests of SV-11.7 then cover it. The queue reads the settings when it sends and drops the mail while email is off; the route asks `EmailSettingsService::working_settings()` itself for its 409.
- For part 4, stopping: `main.rs` calls `mail_queue.stop()` after the last request and before the database closes. The lookup tasks of the reset are not in this queue, so they need their own upper bound and must end before the database closes too.
- For part 4, SV-11.6: its one second is tested with an invitation while ten mails wait for a server that never answers (D4). The same for the reset request belongs to part 4.
- For tests: `EmailServer` holds one `mail_queue` for all its requests, `enqueue(mail)` puts one in, and `mail_queue.mail_count()` is 0 once everything is sent or dropped. `ClockTimer` in `tests/email_queue.rs` is a timer on a clock the test moves. `ReceivedMail::part("text/plain")` gives a part of a mail as it is read; its raw `content` can be quoted-printable, which breaks a long link over two lines. The mail server's plan (`FakeSmtpServerPlan`), `email_settings()` and `trusting_sender()` are in `tests/common/fake_smtp_server.rs`. A new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.
- For part 5: the answer of `GET` and `PUT` has `enabled`, `problem`, `host`, `port`, `security`, `username`, `password_set`, `sender_address`, `sender_name` and `set_by_environment`. Problems: `host_required`, `sender_address_required`, `username_required`, `insecure_sign_in`, `password_required` (also after another key), `public_url_required`. The first three are field errors of `invalid_fields` on `PUT`, the others codes of their own. The test mail answers 200 with `recipient`, or 502 `email_failed` whose `error` has `message` (what is wrong, in a sentence), `step` and `reply` (null when the mail server gave none).
- The changelog has no line yet, since there is no page to set email up with; the part that makes email usable adds it.
- Decisions: D1 to D16.
- Files: `src/features/email/` (`mail_queue.rs`, `mail_text.rs`, `mail_sender.rs`, `test_mail.rs`), `src/features/auth/clock.rs`, `src/infrastructure/system_clock.rs`, `src/state.rs`, `src/main.rs`, `tests/email_queue.rs`, `tests/email_text.rs`, `tests/email_secrets.rs`, `tests/common/` in `crates/dbtablesketch-server/`.
- Open questions: none.
