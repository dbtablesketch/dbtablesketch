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
- [ ] Part 1 Settings and the key
- [ ] Part 2 Sending a mail
- [ ] Part 3 The queue and the mail's text
- [ ] Part 4 Reset by mail
- [ ] Part 5 The Email section
- [ ] Part 6 The reset pages

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/email-sending`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the stored password is encrypted with ChaCha20-Poly1305 from `ring`, which the server already builds for TLS, as a direct dependency at the version of `Cargo.lock`. Reason: no new code in the binary, and a license the allow list takes.
- D3 (2026-12-27, adviser): `lettre` is built without its default features, with `builder`, `smtp-transport`, `tokio1`, `tokio1-rustls`, `ring` and `rustls-native-certs`; never `webpki-roots` (its license is not on the allow list) and never `tracing` (so that nothing of a mail or a sign-in reaches the log). Part 1 checks that this set builds and corrects it here if not.
- D4 (2026-12-27, adviser): invitations are not mailed here (TM-09 is `email-notifications`), so SV-11.6's one second is tested with the reset mail and the queue itself.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 6.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D4.
- Files: none yet.
- Open questions: none.
