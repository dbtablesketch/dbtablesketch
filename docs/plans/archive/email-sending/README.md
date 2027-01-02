# email-sending Email over SMTP and password reset (#1062)

A server can send email once its admin sets up a mail server, and a person who forgot their password can set a new one from a mail. Email is off on a new instance and nothing else needs it. It covers SV-11 in `docs/plans/acceptance/07-platform.md` and AC-05 in `docs/plans/acceptance/02-diagrams-and-storage.md`.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue email-sending part N from docs/plans/archive/email-sending/README.md.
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
- [x] Part 4 Reset by mail (2026-12-27; its tests first run in CI)
- [x] Part 5 The Email section (2026-12-27; its tests first run in CI)
- [x] Part 6 The reset pages (2026-12-27; its tests first run in CI)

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
- D17 (2026-12-27, part 4): `password_resets` also keeps the address the link went to, and a link stops working when the account gets another one; a changed address is not confirmed any more. Reason: whoever reads the old mailbox could otherwise still set the password, and the new address would count as confirmed. This is the server's half of AC-06.2 for reset links; confirmation links are `email-notifications`.
- D18 (2026-12-27, part 4): `PUT` checks the password rule, then whether the link works, then hashes, and one transaction decides again, stores the hash, confirms the address and ends the sessions. Reason: a token that does not work costs no slow hash, and nothing is half done. It answers 200 without a body, as AC-05.4 says, and `POST` 202 without a body.
- D19 (2026-12-27, part 4): the lookups run one after the other, at most 100 of them; one more is dropped with a warning and still answered 202. A mail counts for the account's stored address, and a request over the 3 mails makes no new link, so the last one keeps working.
- D20 (2026-12-27, part 4): the counting of the snapshot limit is now `features/rate_limit.rs` (`RateLimit`), which the two limits of the reset use too; `SnapshotLimiter` keeps its functions.
- D21 (2026-12-27, part 5): `GET` and `PUT /api/instance/email` also answer `public_url_set`. Reason: `problem` is null while email is off, so the page could not know that the switch must be disabled. With email already on and no public URL, the switch still turns it off.
- D22 (2026-12-27, part 5): the section shows the fields of the environment read-only (the switch and the security disabled), with "Set by the environment." under each. The usual port follows the security until another port is typed. The state is a class with its requests given as functions, as on the team pages, so the preview runs the same code.
- D23 (2026-12-27, part 5): `totalGzipBytes` is raised from 910,000 to 920,000: 913,316 measured on the laptop, 905,462 before. Reason: the section, its state, its client, its texts and the preview's ten states; the total counts lazy chunks too, so loading them later would not make it smaller.
- D24 (2026-12-27, part 6): `/forgot-password` and `/reset-password` open for everybody, signed in or not, and the link alone says whose password is set. After a reset `/login` shows its sentence and sends nobody on, so a browser signed in to another account can sign in with the new password; a reload forgets the sentence, and `/login` then works as before. Reason: a valid link is never lost to a session.
- D25 (2026-12-27, part 6): `/reset-password` keeps the token only in the page's memory, not in session storage as `/invite` does. Reason: it opens an account, and the link in the mail still works after a reload, which the page says ("This page needs the link from the mail"). The address is cleaned with `goto` that replaces the entry, not with SvelteKit's `replaceState`, which writes the page's old address with the token into the history entry; the test on the server build found it.
- D26 (2026-12-27, part 6): no `Referrer-Policy` on the page. Reason: a `Referer` never holds what follows the `#`, and `no-referrer` would make browsers send `Origin: null`, which the cross-origin check (SV-04.13) refuses. The test reads every address, `Referer` and `Origin`.
- D27 (2026-12-27, part 6): `GET /api/instance/public` answers `email_on`, true only while email is on and its settings work, as `POST` decides it. When the page gets no answer it shows the form, since saying that email is off could be wrong.

## Handoff

- Done: all six parts. Part 6: `/forgot-password` and `/reset-password`, Forgot password and the sentence after a reset on `/login`, `email_on` in `GET /api/instance/public`, both pages open signed out (SV-04.14), and their nine states in the preview at `/design-preview/password-reset/<state>`.
- CI: every check of part 5's commit `3179666d` passed (62 of 62). Part 6's session waits for every check on its head commit before `gh pr ready 1137`, so a pull request that is no draft means they passed; read them once more before the merge.
- Not run on the laptop: every test of part 6, which are `password-reset-client.test.ts`, `forgot-password-state.svelte.test.ts`, `reset-password-state.svelte.test.ts`, `auth-client.test.ts`, `tests/e2e/password-reset-preview.spec.ts`, `tests/server/password-reset.spec.ts`, and in the server `guards.rs`, `password_reset.rs` and `sign_up.rs`. `bun run check`, `cargo fmt` and `cargo clippy` passed.
- App size on the laptop: `totalGzipBytes` 918,589 (913,320 on CI before the part), under the budget of 920,000 with about 1,400 bytes left for the next task. The first load is 174,576 (174,488 before): the 88 bytes are the three new routes in the list of routes, which every build holds; nothing of the pages themselves is in it.
- Left: the merge and the fold, which are the adviser's.
- For the adviser, criteria: SV-11.1 to SV-11.8, AC-05.1, AC-05.2, AC-05.4 and AC-05.6 have their tests. AC-05.3 waits for accounts without a password (`single-sign-on`), and AC-05.5 for AC-06.7's notice (`email-notifications`); the rest of both is tested. The texts of SV-04.14 and SV-05.7 name the new pages and `email_on`.
- For the adviser: `people-and-guests` adds fields to `AppState` and `tests/common/mod.rs` too, so the later merge can conflict there, and in `routes.rs` where the open pages are listed.
- For the adviser, outside this task: `/invite` cleans its address with SvelteKit's `replaceState`, so an invitation's token stays in that history entry (`pageUrl`) until the page is left or replaced. `reset-password-start-page.svelte` shows the way around it.
- CI on `aabbe6bf` failed in three tests, fixed in the commit after it: `pg_01_5` and SV-05.5 in `settings-pages.spec.ts` compared the whole public answer without `email_on`, and AC-05.5 found the token in the history entry (D25).
- For `email-notifications`: the place for AC-06.7's notice is after `use_reset` in `password_reset/service.rs`.
- Decisions: D1 to D27.
- Files: in `apps/web/`: `src/lib/features/accounts/` (`forgot-password-*`, `reset-password-*`, `account-page-outcome.svelte`, `account-page-link.svelte`, `load-password-reset-pages.ts`), `src/lib/server-api/password-reset-client.ts` and `auth-client.ts`, `src/lib/i18n/password-reset-messages.ts`, `src/lib/features/design-preview/preview-password-reset.svelte`, `src/routes/{forgot-password,reset-password,login}/`, `src/routes/design-preview/password-reset/`, `tests/server/fake-mail-server.ts` (`plainTextOf`); in `crates/dbtablesketch-server/`: `src/routes.rs`, `src/features/instance/`.
- Open questions: none.
