# email-notifications Invitations and notices by email (#1060)

Server mode only (decision D25). With email set up, an invitation is also sent as a mail, an account can confirm its address, and people hear by mail that a diagram was shared with them or that their invitation was accepted. It covers TM-09 in `docs/plans/acceptance/05-sharing-teams.md`, AC-06 in `docs/plans/acceptance/02-diagrams-and-storage.md`, and what AC-05.5 and SV-11.6 left for it. A server without email works as before and shows none of it.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue email-notifications part N from docs/plans/tasks/email-notifications/README.md.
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
| Worktree | `worktrees/email-notifications` | 2026-12-28 |
| Branch | `feat/email-notifications` from `origin/develop` at `3c3d5b3c`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#1060] summary` | 2026-12-28 |
| Pull request | #1195 (draft; part 5 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #1060 (AC-06), with #1051 (TM-09); part sub-issues #1190 to #1194 (label `part`) | 2026-12-28 |
| Criteria | TM-09.1 to TM-09.5, AC-06.1 to AC-06.7 (AC-06.7 but for a connected provider, ticked after `single-sign-on`), AC-05.5, and the mailed invitation of SV-11.6 (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/email-notifications`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1060] merge develop into feat/email-notifications"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/email-notifications/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- No request but the test mail waits for the mail server, and no transaction is open while a mail is made or sent.
- No answer, page, log line or time taken says whether an address has an account.
- A token is in a mail, after the `#` of its link, and in the body of one request: never in a path, a query, a log line or `Debug` output. The database has only its hash.
- Links start with `DBTABLESKETCH_PUBLIC_URL`, never with the request's `Host`.
- Text that people chose (names of people, teams, diagrams) is escaped in the HTML half of a mail and has no line break in a subject; `example_of_every_kind` in `mail_text.rs` holds every new kind, so its tests cover it.
- A mail holds nothing from inside a diagram, and a guest's mail does not name the diagram's team (TM-06.3).
- SQL exists for SQLite and PostgreSQL; a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Time comes from the `Clock` and `Timer` ports. The next free migration number is taken; look at `develop` before the first push of a migration.
- The design preview gets each new page before the app, for the owner's look. The preview of the canvas (`/d/online-shop`) stays as it is.
- Another task may run beside this one: leave `features/live/` and `crates/dbtablesketch-core/` alone. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- No assertion message of a test prints an address, a token or an id from a variable (CodeQL refuses it).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-mailed-invitations.md` | opus | #1190 | Inviting also sends the mail, with its status, its limits and Send again (TM-09.1, TM-09.3 to TM-09.5, SV-11.6 on the server) |
| 2 | `part-02-invitations-on-the-page.md` | opus | #1191 | What the invite dialogs and lists say about the mail (TM-09.2, TM-09.4) |
| 3 | `part-03-confirmed-addresses-and-notices.md` | opus | #1192 | Confirming an address, and the notices nobody turns off (AC-06.1, AC-06.2, AC-06.7, AC-05.5 on the server) |
| 4 | `part-04-notifications-on-the-server.md` | opus | #1193 | The registry of kinds, both kinds, choices and unsubscribing (AC-06.3 to AC-06.6 on the server) |
| 5 | `part-05-notification-pages.md` | opus | #1194 | Confirming, the switches and unsubscribing on the page, and the pull request ready (AC-06.1, AC-06.5, AC-06.6) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 Mailed invitations (2026-12-28; its tests have run in no place yet, CI on its commit is open)
- [x] Part 2 Invitations on the page (2026-12-28; its tests have run in no place yet, CI on its commit is open)
- [x] Part 3 Confirmed addresses and security notices (2026-12-28; its tests have run in no place yet, CI on its commit is open)
- [x] Part 4 Notifications on the server (2026-12-28; its tests have run in no place yet, CI on its commit is open)
- [ ] Part 5 The pages

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/email-notifications`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): a mail can be made when its turn to be sent comes, from ids, and then be dropped. Reason: AC-06.4 reads the level just before sending, and a retry comes up to 21 minutes later.
- D3 (2026-12-28, adviser): the token of an unsubscribe link is not stored: it names the account and the kind and is signed with a key derived from the instance key for this purpose alone. Reason: every notice has one and they have to work for as long as the mail lies somewhere; a table of them would only grow. A server whose instance key changed answers 404 to old links, and the settings page still works.
- D4 (2026-12-28, adviser): the limits of TM-09.5 and AC-06.1 are counted in memory, as those of the password reset are. Reason: a restart that forgets them lets a few mails more through, and nothing else depends on them.
- D5 (2026-12-28, adviser): a mail that is dropped, for whatever reason, never changes what the request did. Reason: the invitation, the grant and the new password are there with or without it.
- D6 (2026-12-28, part 1): whoever sends an invitation again becomes its inviter, in the mail, in the list and for the limits; its id and what it gives stay. Reason: the mail names the person who really sent it, and the link then depends on the rights of somebody who has them now.
- D7 (2026-12-28, part 1): sending again writes the same audit event as inviting (`invitation_created`, `diagram_invitation_created`, `account_invitation_created`), with the invitation's id. Reason: the log says "invited" already when the same email is invited twice, and three more kinds would tell its reader nothing more.
- D8 (2026-12-28, part 1): the 3 mails a day of TM-09.5 count for one inviter and one address together, as the criterion says "one person's invitations". A request that is refused counts for neither limit.
- D9 (2026-12-28, part 2): with email on, the row of an invitation has a menu with Send again and Revoke; with email off it keeps its Revoke button. Reason: a menu of one entry would only add a step, and nothing changes for a server without email.
- D10 (2026-12-28, part 2): Send again asks first and says that the old link stops working, then shows the new one. Reason: the old link may be in somebody's hands already.
- D11 (2026-12-28, part 2): with email on, the form says before it is sent that a mail goes out, and its button is Send invitation in place of Create link. Reason: nobody should send a mail without knowing.
- D12 (2026-12-28, part 3): all JavaScript may be 1,000,000 bytes gzip, from 990,000. Reason: part 2 measured 990,870 on CI, 3,601 more than `develop` (987,269), with its menu, dialog, status and texts already shared by the three places that invite; part 5 adds two pages and a settings page. The first load stays at 175,777 of 190,000.
- D13 (2026-12-28, part 3): asking to confirm an address that is confirmed answers 409 `email_already_confirmed` and sends nothing. Reason: a mail that changes nothing only confuses, and the page can then show the address as confirmed.
- D14 (2026-12-28, part 3): a notice names the server by its public URL, and the notice of a new address does not say the new one. Reason: an instance has no name of its own, and whoever reads the earlier mailbox may not be the account's owner.
- D15 (2026-12-28, part 3): the message of `email_not_configured` is only "This instance does not send email.", since not only the reset answers it now. `/forgot-password` keeps its own sentence (AC-05.1).
- D16 (2026-12-28, part 4): only a person's first direct grant on a diagram sends a mail; a level that is raised or lowered sends none, and neither does a grant to a group. Reason: the criterion speaks of a direct grant, the person knows the diagram by then, and somebody trying out levels would send one mail for each.
- D17 (2026-12-28, part 4): a mail says the level the person really has when it is sent, which can be higher than the grant when a group gives more. Reason: it says what they can do.
- D18 (2026-12-28, part 4): the mail of an accepted invitation is dropped when either of the two has left the team or has no level on the diagram by then. Reason: it would say something that is not true any more.
- D19 (2026-12-28, part 4): the mail of an invitation is made at its turn too, and dropped when its link works no more. Reason: it would hold a link that answers 404.
- D20 (2026-12-28, part 4): `GET /api/unsubscribe/<token>` sends a browser to the page `/unsubscribe#<token>`. Reason: some mail programs open the address of the header instead of sending the `POST`, and opening may change nothing.
- D21 (2026-12-28, part 5): the Docker image's `compressedBytes` from 19,490,000 to 21,490,000, by the rule in `performance-budgets.json` (measured plus about 10%, rounded up to the next 10 kB). Reason: part 4's image is 19,530,853 bytes, 133,538 more than the branch's base (19,397,315), all of it the feature's own code: no crate was added.

## Handoff

- Done: parts 1 to 4. Of part 4: a person's first direct grant on a diagram mails them (`diagram_shared`), and an accepted invitation to a team or a diagram mails whoever made it (`invitation_accepted`). Both are made at their turn to be sent, and before each later try, from ids: address confirmed, account not suspended, kind on, level or membership still there; else they are dropped, and the log says only their kind. An invitation's mail is made at its turn too and dropped when its link works no more.
- Local checks: `cargo check`, `clippy` and `fmt` pass, format and lint too, and the types but for the 4 known errors in `apps/web/src/lib/core/` about `wasm-modules/`, which this worktree has not built.
- Not run yet: every test of part 4: `tests/notifications.rs` (AC-06.3 to AC-06.5), `tests/unsubscribe.rs` (AC-06.6), the unit tests in `features/notifications/`, the changed `invitation_mails.rs` (a new test for dropped mails; its sender moved to `tests/common/keeping_sender.rs`), `share_id_log.rs` and `SIGNED_IN_API_ROUTES`.
- CI: the run on `91b21427` (parts 1 to 3) was read to its end: on SQLite and PostgreSQL every server test passed but one, `ac_05_6_one_address_gets_3_mails_in_an_hour`, which did not count part 3's notice of a new password; it is fixed in a commit of its own. The Windows job stopped at the same test, so what comes after it has not run there. `js`, `server e2e` (part 2's browser tests) and the other e2e jobs passed. CI on part 4's commits is open: part 5 reads it first and fixes what failed.
- Checked by the adviser on Part 4 is checked from its Status, Handoff and commits; its code is read while part 5 runs.
- Left: part 5.
- For part 5, the API: `GET /api/account/notifications` answers `{"diagram_shared": true, "invitation_accepted": true}`; `PUT` takes any of them and answers all (422 `invalid_fields` with `unknown_notification_kind` or `setting_boolean_required`; both 401 signed out). `POST /api/unsubscribe` with `{"token"}` works signed out and answers `{"kind": "diagram_shared"}`, or 404 `unsubscribe_link_not_found`. The page can name the kind before its button is pressed: a token is `<kind>.<user id>.<signature>`.
- For part 5, the pages: `/unsubscribe` and `/confirm-email` have no page yet and have to join the pages that open signed out in `page_redirect` (`routes.rs`). Until then both go to `/login`, which loses what stands after the `#`. `UNSUBSCRIBE_PAGE_PATH` is in `features/notifications/mail_at_its_turn.rs`, `CONFIRMATION_PAGE_PATH` in `features/email_confirmation/service.rs`. The changelog has the two mails, but neither the confirmation nor the settings page.
- For part 5, from part 3: `POST /api/account/email-confirmation` sends the link `/confirm-email#<token>` (202; 409 `email_not_configured` or `email_already_confirmed`; 429 `too_many_email_confirmations` with `Retry-After`), and `PUT` with `{"token"}` confirms (204; 404 `confirmation_not_found`). `GET` and `PATCH /api/account` answer `user.email_confirmed`; the session, sign-in and the user list do not.
- For part 5, from part 2: `AuthClient.readIsEmailOn()` says whether email is on, false when that cannot be read. The preview has `teams/owner-email` and `users/email`, `email-invite`, `email-queued`, `email-not-sent`. `turnEmailOn` in `invitation-mails.spec.ts` sets the fake mail server up; move it to a helper file when a second spec needs it. Of the 1,000,000 bytes for all JavaScript about 9,100 are free.
- For `discussions-live-and-mails`: a new kind is a type that implements `Notification` (`features/notifications/kind.rs`), an entry in `NOTIFICATION_KINDS` and its mail in `mail_text.rs` with `unsubscribe_links`. It needs no migration.
- For `single-sign-on`: the notice for a connected or disconnected provider is a variant of `AccountChange` in `mail_text.rs`.
- Not looked at (part 2): the guests in Manage access with email on, since the canvas preview stays without email; the server test checks them with axe and at 360.
- Known and left so: a list does not follow a mail by itself, it is read again when the dialog with the link closes and when the page is loaded. Taking a grant away and giving it again mails again; the criteria name no limit, and the person can turn the kind off. The one-click headers count for a mail service only when the mail server signs them (DKIM), which is up to whoever runs it.
- Decisions: D1 to D20.
- Files: `features/notifications/` (new), `features/email/` (`mail_queue.rs`, `mail_sender.rs`, `mail_text.rs`), `features/invitations/` and `features/access/grants/` (both tell the notifications), `infrastructure/` (`instance_key.rs` signs, `smtp_sender.rs` writes the headers, `db/notification_sql.rs` with one adapter for each database), migration `0018_notification_choices.sql`, `logging.rs`, `error.rs`, `state.rs`.
- Open questions: none.
