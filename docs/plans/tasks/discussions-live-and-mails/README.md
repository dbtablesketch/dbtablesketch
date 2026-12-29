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
- [x] Part 3 Writing undisturbed (2026-12-29; its tests have not run yet, CI on the commit is open)
- [x] Part 4 Mentions on the server (2026-12-29; its tests have not run yet, CI on the commit is open)
- [x] Part 5 Mentions in the field (2026-12-29; its tests have not run yet, CI on the commit is open)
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
- D19 (2026-12-29, part 3): without a connection the browser looks every 25 seconds, not every 30 as D5 says. Reason: RT-03.8 allows 30 seconds until a message shows, and the requests take some of them.
- D20 (2026-12-29, part 3): others' messages in the open thread are gathered for 1.5 seconds and told to a screen reader as one sentence: the author and the beginning for one, "3 new messages" for several. An own one is told at once. Reason: each event has one message, so without waiting each would be a sentence of its own.
- D21 (2026-12-29, part 3): a thread that was open here and is found deleted by a reading, without an event, says "This discussion was deleted."; a link to none says "This discussion does not exist anymore." as before. Reason: nobody knows the name then, but that it was there is known.
- D22 (2026-12-29, part 3): the list does not follow its end while a message in it is being changed. Reason: the field would move away from under the person's hands.
- D23 (2026-12-29, part 4): a deleted account's id is replaced by `@{deleted}` in the texts that mention it, in the transaction of the deletion, without a count or `edited_at`. Reason: DS-01.7 leaves nothing of the person, and DS-09.1 can still show "Deleted account".
- D24 (2026-12-29, part 4): a mention has its own read mark, `is_read`, and the count of the write that made it, `stored_at_count`. Reason: it can be older than the person's first look (DS-03.6), or come with a change of a message they have read; neither the thread's mark nor `read_before` can say that.
- D25 (2026-12-29, part 4): the person themself and a suspended account are not offered, so a mention of either is refused as any other; a guest is offered those who have written and can still open the diagram. Reason: one query decides what is offered and what is refused, so they cannot differ.
- D26 (2026-12-29, part 4): the list has `first_message_mentions` beside the beginning, with only the people in it, and the beginning ends before a mention that the cut goes through. Reason: the list shows names too, and half an id is nothing to read.
- D27 (2026-12-29, part 5): the field stays a plain `textarea` with a listbox (`aria-autocomplete`, `aria-activedescendant`), not a `combobox`. Reason: HTML allows no other role on a `textarea`, and axe reports one.
- D28 (2026-12-29, part 5, from the adviser): a message that mentions somebody since a change is marked once more when its own end is seen, whatever number was marked before. A mark for a newer message clears it too, as the server counts it. Reason: the dot would stay on a thread whose messages were all read.
- D29 (2026-12-29, part 5): the numbers are read again after somebody else's changed text too (in place of D14's exception), and the list when that thread is unread or the text mentions anybody. Reason: a mention can come or go with a change, and only the server knows whether it was seen.
- D30 (2026-12-29, part 5): the length that counts is that of the stored text, with ids. Reason: the server counts that one.
- D31 (2026-12-29, part 5): `discussionsPanelGzipBytes` goes from 45,000 to 51,000: 45,756 measured, plus about 10%, rounded up to the next kB, the rule it was set by. Reason: the live panel of parts 2 and 3 and the mentions; they add no dependency.

## Handoff

- Done: parts 1 to 5. Part 5:
  - `mention-text.ts`: the field's text with the places of the people chosen (`FieldText`), to and from the stored text, moving with each edit; the cursor tells two equal names apart. `MessageDraft` keeps it: `text` is with names, `storedText` with ids. A name that was edited is plain text (D6).
  - `mention-choice.svelte.ts` and `mention-menu.svelte`: the list at the field, over or under it, in the browser's top layer. `mentionable-people.svelte.ts` reads `GET .../discussions/people` at the first `@`, and again after the panel was opened anew or a mention was refused.
  - `readMessage(text, mentions, readerId)` makes a node for each mention, also in what shows as typed; in code it is the name as text. One's own is marked (`data-mention="reader"`).
  - `mention_not_allowed` keeps the text and says that somebody mentioned can no longer open the diagram.
  - Unread by a change (D28, D29): `isToSeeAgain` and `markSeenAgain` in `thread-state.svelte.ts`, sent when the end of that message is in view.
  - The pretend server knows people, mentions and their read marks. The preview's discussion about `orders` has a message with mentions; an `@` in a field shows the list.
- Checked on the laptop: `bun run check`, and the build for a server: the Discussions panel has 45,756 bytes of now 51,000 (D31; 42,282 on part 4's commit, 40,385 before this plan).
- Part 4's commit (`7012ec9c`): every check passed, its new Rust tests on SQLite and PostgreSQL among them, so nothing had to be mended. One server e2e test was flaky and passed on its second try: TM-08.9 in `single-sign-on-account.spec.ts:150`. The Docker image has 21,589,310 bytes of 23,750,000. The summary of 500 threads on PostgreSQL takes 19.6 ms, all unread (14.8 before the mentions).
- Not run yet, CI on the part's commit is open: `mention-text.test.ts`, `mention-choice.svelte.test.ts`, new tests in `live-discussions.svelte.test.ts`, `message-drafts.svelte.test.ts`, `fake-discussions.test.ts`, `discussions-client.test.ts` and `message-text/`, and the server e2e files `discussions-mentions.spec.ts` (4 tests) and `discussions-mentions-preview.spec.ts` (light and dark, axe).
- For part 6, first: read the check runs of part 5's commit and fix what failed. Then: whom a change newly mentions is `new_mentions` in `discussion_sql.rs`, inside the transaction; the service is not told yet.
- Known limit: without a live connection, a mention that a change adds to a message on an older page that is not loaded is unread until the thread is opened anew.
- Checked by the adviser on Status, D27 to D31, Handoff and CI on part 4's commit, where every check passed; the diff is read while part 6 runs, and what is found goes into its tab. Its new tests had not run yet
- Left: parts 6 and 7.
- Decisions: D1 to D31; D27 to D31 are new.
- Files: `apps/web/src/lib/features/discussions/`, `apps/web/src/lib/server-api/discussions-client.ts`, `apps/web/src/lib/i18n/discussion-messages.ts`, `apps/web/src/lib/features/design-preview/preview-discussions.ts`, `apps/web/tests/server/`, `performance-budgets.json`, `CHANGELOG.md`.
- Open questions: none.
