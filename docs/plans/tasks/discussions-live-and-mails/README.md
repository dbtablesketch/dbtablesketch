# discussions-live-and-mails Discussions live, mentions and mails (#175)

Server mode only (decision D27). What somebody writes in a discussion shows for everybody who has the diagram open, a message can mention people, and a mention or an answer mails those who are away. It builds on `discussions-server`, `discussions-panel` and `discussion-badges`, on the live connection of `live-server`, `live-editor` and `presence`, and on `email-notifications` (all in `docs/plans/archive/` once merged; read only what a part lists).

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue discussions-live-and-mails part N from docs/plans/tasks/discussions-live-and-mails/README.md.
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
| Worktree | `worktrees/discussions-live-and-mails` | 2026-12-28 |
| Branch | `feat/discussions-live-and-mails` from `origin/develop` at `5f5a7428`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#175] summary` | 2026-12-28 |
| Pull request | #1278 (draft; part 7 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #175 (RT-03), with #1057 (DS-09); part sub-issues #1271 to #1277 (label `part`) | 2026-12-28 |
| Criteria | RT-03.1 to RT-03.8, DS-09.1 to DS-09.7, DS-03.6 and DS-07.1 (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/discussions-live-and-mails`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#175] merge develop into feat/discussions-live-and-mails"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/discussions-live-and-mails/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The names in this plan's facts were checked on 2026-12-29 against the merged code of `discussion-badges`: where the merged code differs, follow the code and say so in Handoff.
- The editor reaches discussions through `discussionsInEditor` in `load-discussions-panel.ts` alone, which is undefined in the static build; `diagram-editor.svelte` imports nothing of `features/discussions/` directly.
- The panel had 40,384 of 45,000 bytes on 2026-12-29, and all JavaScript is close to its budget (`performance-budgets.json`). Make it small first; then a budget may go up by what is needed, with the numbers in Handoff.
- Discussions are written over REST alone and are never a batch: no revision, no `updated_at`, no undo step, no kept batch.
- No answer and no event holds an email or a team's name, and no log line and no mail holds the text of a message.
- The storing of a batch (`features/live/`) gets no slower (RT-01.9) and waits for no write of a discussion.
- The design preview (`/d/online-shop?show=discussions`) shows each new look first, from the same components, which take props and know no request.
- The static build has no file of it (DS-07.6). Rust tests run on SQLite and PostgreSQL, and a new file of them has to be named in `scripts/ci/server-tests-on-both-databases.ts`, or the check of both databases fails; server e2e tests go in small files `apps/web/tests/server/discussions-<topic>.spec.ts`, each with its own page and diagram.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-told-by-the-server.md` | opus | #1271 | Each stored write reaches everybody connected, in order, and what was missed is found (the Rust half of RT-03.2, RT-03.3 and RT-03.5 to RT-03.8) |
| 2 | `part-02-live-panel-and-badges.md` | opus | #1272 | The panel, the badges and the tab's number follow without a reload (RT-03.1, RT-03.3, RT-03.5, RT-03.7) |
| 3 | `part-03-writing-undisturbed.md` | opus | #1273 | No event disturbs somebody who writes or reads, a lowered level, and the way without a WebSocket (RT-03.4, RT-03.6, RT-03.8) |
| 4 | `part-04-mentions-on-the-server.md` | opus | #1274 | Who may be mentioned, by whom, and what is stored (DS-09.2, DS-09.3, DS-03.6, DS-07.1) |
| 5 | `part-05-mentions-in-the-field.md` | opus | #1275 | Typing @ offers people, and messages show names (DS-09.1) |
| 6 | `part-06-mails.md` | opus | #1276 | A mail for a mention and for an answer, after two minutes, to the right people (the Rust tests of DS-09.4 to DS-09.6) |
| 7 | `part-07-settings-and-ready.md` | opus | #1277 | Both kinds among the switches, the whole way tested, and the pull request ready (DS-09.7) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 Told by the server (2026-12-29; its Rust tests have not run yet, CI on the commit is open)
- [x] Part 2 Live panel and badges (2026-12-29; its tests have not run yet, CI on the commit is open)
- [ ] Part 3 Writing undisturbed
- [ ] Part 4 Mentions on the server
- [ ] Part 5 Mentions in the field
- [ ] Part 6 Mails
- [ ] Part 7 Settings, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/discussions-live-and-mails`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the writes and the telling of one diagram's discussions go one after the other in one server, by a lock of their own on the open diagram, taken only when somebody is connected; it is not the lock of the batches. Reason: the counts then arrive in order, so a gap means that something was missed.
- D3 (2026-12-28, adviser): whoever joins takes the place among the receivers first and reads `discussion_count` after it; the browser ignores an event whose count is not above the one it has. Reason: nothing falls between the two.
- D4 (2026-12-28, adviser): a change of another server on the same database is told as `discussion_count` alone, a message with only that number, found at the round of every 30 seconds; the browser then reads again. Reason: that server does not know what happened, only that something did.
- D5 (2026-12-28, adviser): without a live connection the browser reads the summary every 30 seconds while the page is visible, and the open thread and the list only when the count has changed. Reason: RT-03.8 at the cost of one small request.
- D6 (2026-12-28, adviser): a mention is stored in the text as `@{account id}`, and each message, in every answer and event, has `mentions`, a list of id and name. In the field it is shown as `@Name`; what was chosen is kept beside the text, and a name that was changed by hand is plain text again. Changing a message turns the ids back into names. Reason: the name follows a rename, and text alone never mentions somebody by accident.
- D7 (2026-12-28, adviser): on a changed message only the people it newly mentions are judged and mailed. Reason: a message must stay changeable after somebody it mentions lost access.
- D8 (2026-12-28, adviser): a mail that waits its two minutes has no place among the 1,000 of the mail queue; those that wait have a limit of 1,000 of their own, and beyond it a new one is dropped with a warning. Reason: a busy diagram must never push out the mail of a password reset.
- D9 (2026-12-28, adviser): waiting mails are lost at a restart, as every mail is (D25). Reason: the message still shows as unread, and a stored queue would hold nothing else.
- D10 (2026-12-28, adviser): a mention wins over an answer: whoever gets the one gets no other for that message, also when they turned mentions off. Reason: they chose not to hear of it.
- D11 (2026-12-29, part 1): `discussion_read` goes to every connection of the person, the tab that sent the request too. Reason: a REST request does not name its connection, and the message only repeats what that tab knows.
- D12 (2026-12-29, part 1): an event has `user_name` beside `user_id`. Reason: RT-03.4 says "Omar deleted this discussion.", and who deleted it need not be among the people who are here.
- D13 (2026-12-29, part 1): `message_deleted` has `message_id` and `message`, the first message without its text when it stays, else null. Reason: the REST answer is an empty 204, so the event says what the thread has from then on.
- D14 (2026-12-29, part 2): the numbers of the badges and the tab are read again after each event but a changed text, one request at a time and none when an answer has the count already. Reason: they hang on what else is unread and on where the discussion was, which no event says. The list and the open thread take in what an event says without a request.
- D15 (2026-12-29, part 2): the list is read again when an event cannot tell how it looks afterwards: an answer in a discussion that is not among the loaded ones, a deleted message, one that is reopened or comes to the listed object, and a row that goes while there are more pages. Reason: the list then is as after a reload, which RT-03.3 compares.
- D16 (2026-12-29, part 2): after a lost connection the numbers and the list are read also when the count is the same, the open thread only when it is another. Reason: a read mark of another tab has no count, so nobody can tell whether one was missed.
- D17 (2026-12-29, part 2): when somebody deletes the discussion that an object is being chosen for, the mode ends with "This discussion does not exist anymore." as a short notice. Reason: the panel may be closed, as in D17 of `discussion-badges`.
- D18 (2026-12-29, part 3, from the adviser): `docker.compressedBytes` goes from 21,560,000 to 23,750,000: 21,586,127 measured on part 2's commit (develop had 21,492,043), plus about 10%, rounded up to the next 10 kB. What is the same for every write of a discussion is compiled once now (`write_and_tell`). Reason: the server code of part 1, and parts 4 and 6 add more.

## Handoff

- Done: parts 1 and 2. Part 2: `LiveSession` gives what the server says of discussions to `onDiscussions`, beside `onPeople` and before the line of the core; `diagram-editor.svelte` passes it to `discussions.live` (`live-discussions.ts`, no runes, so not `.svelte.ts`). That holds the count, and calls `DiscussionSummary.read(upToCount)` and the panel's `takeEvent`, `takeReadMark` and `readAgain`.
  - `threads-after-event.ts` and `thread-after-event.ts` are the list and the thread after an event, without state. `ThreadState.load(true)` reads the older messages that show again too. An answer from before an event is dropped and read once more.
  - While `live.isFollowing`, an own write asks for no numbers by itself (`editor-discussions.svelte.ts`); without a connection it does as before.
  - `telling-server-under-test.ts` makes the messages of the pretend server for Vitest. `followLiveConnection` has `dropDiscussions` for Playwright.
- Checked on the laptop: format, lint and types. Sizes, built here: the panel 41,319 of 45,000 bytes, all JavaScript 1,041,399 of 1,046,000. No budget was raised.
- Not run yet, CI on the part's commit is open: `live-discussions.test.ts`, the new tests in `live-session.svelte.test.ts`, `discussion-summary.svelte.test.ts` and `editor-discussions.svelte.test.ts`, `tests/server/discussions-live.spec.ts` (5 tests), `tests/server/discussions-live-gaps.spec.ts` (3 tests), and the two tests changed since events come in now: DS-06.4 in `discussions-levels.spec.ts` and DS-03.6 in `discussions-reading.spec.ts`. Every other server e2e test of discussions runs with events for the first time too.
- Part 1's commit (`63a80501`), when part 2 was pushed: no check had failed, but the Rust tests, the server tests on PostgreSQL and every e2e job had not finished, and this push cancels them. So part 1's 11 Rust tests have no result yet, and run with part 2's commit.
- Still open from part 1's Done when: `live_batch_speed` (step "Batches and typed code on 2,000 tables" in the jobs rust (ubuntu-latest) and server tests (PostgreSQL 15)) has no numbers yet. Part 3 reads them in the run of part 2's commit and writes both here.
  - Before (from `docs/plans/archive/live-editor/README.md`, the slowest of 100 beside storing it, SQLite and PostgreSQL): moving a table 4.5 and 6.6 ms, renaming a column 0.4 and 0.7, adding a table 4.1 and 4.8, of 20; storing one 2.8 ms at most.
- For part 3, first: read the check runs of part 2's commit and fix what failed. The tests of RT-03.1 and RT-03.5 allow one second for what shows (`atOnce`); when only that is short on a slow runner, look at the time of the request for the numbers first.
- For part 3, what is there: a new message in the open thread moves nothing, so one below the view is not seen. A deleted thread becomes `gone` with the sentence of a link to none, and the unsent text is offered to be copied; `user_name` of the event is not kept yet. A read mark that comes in starts no other one. `isFollowing` is no rune: polling needs to hear when it changes.
- Checked by the adviser on the commit, Status, D14 to D17 and Handoff; the diff is read while part 3 runs, and what is found goes into its tab
- Left: parts 3 to 7.
- Decisions: D1 to D17; D14 to D17 are new.
- Files: `apps/web/src/lib/features/discussions/`, `apps/web/src/lib/features/live/live-session.svelte.ts`, `docs/plans/09-core-interface.md` (Discussions on the connection). `CHANGELOG.md` has a line now.
- Open questions: none.
