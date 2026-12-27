# discussions-server Discussions on the server (#176)

Server mode only (decision D27). The server's half of discussions: threads and messages in tables of their own, who may do what with them, read marks for each person, and a proof that nobody can learn of them through a share link. No page changes: the panel is `discussions-panel`, the badges and the last name of a deleted object `discussion-badges`, the live events, mentions and mails `discussions-live-and-mails`. It covers the server's part of DS-01 to DS-07 and DS-10.4 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue discussions-server part N from docs/plans/tasks/discussions-server/README.md.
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
| Worktree | `worktrees/discussions-server` | 2026-12-28 |
| Branch | `feat/discussions-server` from `origin/develop` at `f7bc0ae3`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#176] summary` | 2026-12-28 |
| Pull request | #1202 (draft; part 5 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #176 (DS-01), with #178 (DS-03), #179 (DS-04), #180 (DS-05), #181 (DS-06) and #182 (DS-07); part sub-issues #1197 to #1201 (label `part`) | 2026-12-28 |
| Criteria | DS-01.1 to DS-01.3, DS-01.7, DS-03.5, DS-03.6 (but for mentions), DS-04.3, DS-05.4, DS-06.1, DS-06.3, DS-06.4, DS-07.1 (but for a mention), DS-07.2, DS-07.3, DS-07.5; and the Rust tests of DS-01.4, DS-01.5, DS-02.6, DS-03.7, DS-04.1, DS-04.2, DS-05.3, DS-06.2, DS-06.5, DS-06.7 and DS-10.4, which are ticked with the panel (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/discussions-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#176] merge develop into feat/discussions-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/discussions-server/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A discussion is no change of the diagram: no `revision`, no `updated_at`, no batch, no new thumbnail. Only `diagrams.discussion_count` goes up, and no route below a share id or an embed reads it.
- Every write judges the person's level in its own transaction (`LevelCheck`, `begin_checked_write`) and has the diagram's row locked from there on, so two writes on one diagram come one after the other on PostgreSQL too.
- Every route below a diagram has its line in `ROUTE_RULES` and its request in `example_request` (`tests/common/diagram_requests.rs`). None is in the rows of SV-12.1, so each has `WRITES_NO_EVENT`.
- An answer names people by id and name only, never an email, a level or a team.
- A thread or message id of another diagram answers 404 `not_found` as an unknown one.
- SQL exists for SQLite and PostgreSQL, statements that are the same in `infrastructure/db/discussion_sql.rs`; a new test file goes into `databaseTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Time comes from the `Clock` port. The next free migration number is taken; look at `develop` and at the open pull requests before the first push of a migration, since `email-notifications` brings some too.
- Other tasks run beside this one: leave `features/live/`, `features/email/`, `features/notifications/`, `features/invitations/` and `crates/dbtablesketch-core/` alone, and `apps/web/` too. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- No text of a message, no name and no id from a variable is in a log line or in the assertion message of a test.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-threads-and-messages.md` | opus | #1197 | The tables, starting a thread and answering (DS-01.1 to DS-01.3, DS-10.4) |
| 2 | `part-02-reading-and-marks.md` | opus | #1198 | The list, a thread, the summary and what a person has read (DS-03.5, DS-03.6, the routes of DS-02.6 and DS-03.7) |
| 3 | `part-03-status-and-attaching.md` | opus | #1199 | Resolving, reopening and attaching elsewhere (DS-04.3, DS-05.4, the routes of DS-04.1, DS-04.2 and DS-05.3) |
| 4 | `part-04-changing-and-deleting.md` | opus | #1200 | Own messages, other people's, whole threads, deleted accounts, and every level (DS-01.7, DS-06.1, DS-06.3, DS-06.4) |
| 5 | `part-05-nothing-in-public.md` | opus | #1201 | The proof over every shared route, the documents that lack threads, and the pull request ready (DS-07.1 to DS-07.3, DS-07.5) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 Threads and messages (2026-12-28; its tests have not run yet, CI on the commit is open)
- [x] Part 2 Reading and marks (2026-12-28; its tests have not run yet, CI on the commit is open)
- [x] Part 3 Status and attaching (2026-12-28; its tests have not run yet, CI on the commit is open)
- [x] Part 4 Changing and deleting (2026-12-28; its tests have not run yet, CI on the commit is open)
- [ ] Part 5 Nothing in public

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/discussions-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): one counter gives the order of everything: each write raises `diagrams.discussion_count` by one while the diagram's row is locked, and a message keeps the number it was stored at (`stored_at_count`). `diagram_discussion_reads.read_before` holds such a number and not a time, in place of what `06-data-model.md` says. Reason: a time is taken before the transaction, so a message could be stored after a mark and still be older than it, and nobody would ever see it as unread.
- D3 (2026-12-28, adviser): a thread keeps the highest `number` it gave (`last_message_number`). Reason: after the newest message is deleted `MAX(number) + 1` would give its number again, and a person who had read that one would not see the new one as unread.
- D4 (2026-12-28, adviser): `discussion_mentions` and `reply_mailed_at` are not made here. Reason: `discussions-live-and-mails` knows what they need, and a table nobody writes cannot be tested.
- D5 (2026-12-28, adviser): `last_anchor_name` is made here and stays null; `discussion-badges` writes it, in the transactions that change a document. Reason: those are in `features/live/`, where another task works now.
- D6 (2026-12-28, adviser): the first request for the summary or the list of a diagram makes the person's `diagram_discussion_reads` row. Reason: that is the first time they open it in an editor that knows of discussions, and no request more is needed. A `GET` that stores this one mark is safe to send twice.
- D7 (2026-12-28, adviser): a character of DS-10.4 is a Unicode code point, on the server and in the field. Reason: UTF-16 units would count an emoji twice, and what a person sees as one can be any length.
- D8 (2026-12-28, part 1): the ids of threads and messages must be UUID v7 in their usual spelling, as those of live batches, and not any text that is not empty, as a diagram's are; anything else is a 422 with the field code `id_invalid`. Reason: a diagram's id can come from a file, these never do, and PostgreSQL would answer 500 for one with U+0000 or too long for its index.
- D9 (2026-12-28, part 1): a thread sent again answers with its first message only, also when it has answers by then, and with its status of now. Reason: the request made only that message, and the list of messages can be long; part 2 reads the rest.
- D10 (2026-12-28, part 1): `discussion_threads.newest_stored_at_count` holds the `stored_at_count` of the thread's newest message, with one partial index for open and one for resolved threads. Reason: the list by newest message needs one ordered column, and a count has no ties. Whoever deletes the newest message (part 4) sets it back to that of the newest one left.
- D11 (2026-12-28, adviser): one's own answer writes no read mark. Reason: a message of somebody else that came in just before may not have been seen, and one's own never counts as unread anyway.
- D12 (2026-12-28, part 2): a read mark and the first look raise no `discussion_count`. Reason: they are one person's alone; raised, everybody connected would see a gap in the count and read again (`09-core-interface.md`, Discussions on the connection).
- D13 (2026-12-28, part 2): the cursor of the list is the last thread's `newest_stored_at_count`, that of a thread the last message's `number`. A thread that gets a message between two pages is on no later page, and the later page's `discussion_count` is higher than the first one's: the reader then reads the first page again and puts the threads together by id. Reason: nothing is shown twice, and the count tells without another request that something moved.
- D14 (2026-12-28, part 2): in the summary the numbers of an anchor are about its open threads, while `unread_count` of the whole diagram counts resolved ones too. A deleted message (`text` NULL) is never unread, and one of a deleted account is somebody else's. Reason: a thread can be resolved right after an answer nobody has seen yet; a badge is only there for open threads.
- D15 (2026-12-28, part 3): a thread that has the asked status or anchor already answers 200, and neither the thread nor `discussion_count` changes; attaching clears `last_anchor_name` all the same. An unknown thread answers 404 before `anchor_not_found`, and `invalid_status` is told before the level is asked, as `invalid_visibility` is. Reason: a request sent again is no event, and the live messages of D27 are one for each count.
- D16 (2026-12-28, adviser): `PUT /discussions/read` takes `{ discussion_count }`, the count the reader got from the list or the summary, and `read_before` becomes the smaller of it and the diagram's own, never lower than it is; a negative one is a 422 `invalid_fields` with the field code `count_invalid`, a missing one a 400. Reason: marked up to the server's count of that moment, a message that came in after the panel last read the list would be read by nobody and never show as unread (as in D11).
- D17 (2026-12-28, part 4): a deleted first message loses its text and `edited_at` and keeps its author and time; from then on changing or deleting it answers 404. Reason: "edited" says nothing about a message without a text, and the starter's right to delete the thread needs the author.
- D18 (2026-12-28, part 4): `PUT .../messages/{message_id}` tells a wrong text (422) before a missing thread or message (404) and before somebody else's (403), as an answer does, unless the id is no UUID v7. The 403 for changing says "Only the person who wrote a message can change it."; the one for deleting is that of a level that is too low. Reason: the first helps nobody by getting more access, the second does.
- D19 (2026-12-28, part 4): on PostgreSQL, deleting an account also locks every diagram the person started, resolved or wrote a thread in, together with their own diagrams. Reason: deleting a thread and deleting an account take the same thread and message rows in different orders and could stop each other.

## Handoff

- Done: parts 1 to 4. Part 4: `PUT` and `DELETE /discussions/{thread_id}/messages/{message_id}` and `DELETE /discussions/{thread_id}`, on both databases, and no migration. Each raises `discussion_count` by one; the same text again does not. The two `DELETE`s have two lines in `ROUTE_RULES`, `Discuss` for one's own and `Change` for another person's, and the level edit is judged in the same transaction as who wrote what (`check_level_for_write`, now in SQLite too).
- The foreign keys are enough for a deleted account (DS-01.7); only the locks of D19 are new.
- CI on `8d064d96` (part 3): when part 4 looked last, just before its push, nothing had failed, but `rust (ubuntu-latest)`, `server tests (PostgreSQL 15)` and the e2e jobs were not done. The push cancels that run, so the tests of part 3 are first told by the run of part 4's commit.
- Not run yet: `tests/discussion_status.rs` and the changes of `tests/discussion_marks.rs` (part 3); `tests/discussion_rights.rs` (9 tests) and `tests/discussion_deleting.rs` (7 tests), both new; `ds_06_7_...` in `tests/diagram_moves.rs`; and what the new routes change in `diagram_route_levels`, `guests`, `guards` and `embed_tokens`. `cargo clippy --all-targets` and `cargo fmt --check` pass. `bun run check` stops only at the web typecheck, since this worktree has no built `wasm-modules/`.
- CI on part 4's commit is open: part 5 reads its check runs first.
- Checked by the adviser on its code is read and nothing was found; the tests of parts 3 and 4 have not run yet
- Left: part 5.
- For part 5: `RouteServer` of `tests/common/diagram_requests.rs` has two discussions now, the member's (`0xd0`) and the owner's (`0xd8`), each with one message that has the thread's id; a `DELETE` of the row `Change` names the owner's. `tests/common/discussion_steps.rs` has `start_discussing`, `has_started`, `has_answered`, `change_message`, `delete_message`, `delete_thread`, `discussion_count` and `is_stored_anywhere`. The order of the discussion lines in `ROUTE_RULES` matters to `guests` and `discussion_rights`, which send them all to one server: the deletions stay last.
- For every new route: a line in `ROUTE_RULES`, `example_request` and `SIGNED_IN_API_ROUTES` (whose length is in its type), its ids in the path helpers of `guests.rs` and `embed_tokens.rs`, and the method in `NoDiscussionRepository` of `tests/common/mod.rs`.
- Decisions: D1 to D19.
- Files: `crates/dbtablesketch-server/src/features/discussions/`, `src/features/access/route_rules.rs`, `src/infrastructure/db/discussion_sql.rs`, `sqlite.rs`, `sqlite/discussions.rs`, `postgres/discussions.rs` and `postgres/account_deletion.rs` beside it, and the tests named above.
- Open questions: none.
