# discussions-panel Discussions in the editor (#177)

Server mode only (decision D27). The Discussions tab of the right panel: starting a thread on a table, a group, a note or the whole diagram, reading and answering, resolving, changing and deleting, and what a message's text can hold. The server has every request since `discussions-server` (`docs/plans/archive/discussions-server/README.md`). Badges, deleted objects and attaching elsewhere are `discussion-badges`; what comes in live, mentions and mails are `discussions-live-and-mails`.

The work is nine parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue discussions-panel part N from docs/plans/tasks/discussions-panel/README.md.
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
| Worktree | `worktrees/discussions-panel` | 2026-12-28 |
| Branch | `feat/discussions-panel` from `origin/develop` at `79c1b772`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#177] summary` | 2026-12-28 |
| Pull request | #1237 (draft; part 9 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #177 (DS-02), with #176 (DS-01), #178 (DS-03.5), #179 (DS-04), #181 (DS-06), #182 (DS-07) and #1058 (DS-10); part sub-issues #1228 to #1236 (label `part`) | 2026-12-28 |
| Criteria | DS-01.4 to DS-01.6, DS-02.1 to DS-02.7, DS-03.5, DS-04.1, DS-04.2, DS-04.4, DS-06.2, DS-06.5 to DS-06.7, DS-07.6, DS-10.1 to DS-10.6 and DM-06.5; DS-07.4 is tested here but for the badges and ticked after `discussion-badges` (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/discussions-panel`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#177] merge develop into feat/discussions-panel"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/discussions-panel/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The design preview (`/d/online-shop`) shows each new look first and is built from the same components in `features/discussions/`, which take props and know no request. Never change what the preview had before.
- Nothing of a message goes through `{@html}`, `innerHTML` or an attribute made from its text but a checked `href`.
- What somebody typed is never lost in silence: a failed request, another thread, a closed panel and a lost level leave it in the field, or offer Copy text.
- Discussions are no change of the diagram: no undo step, no save status, no `PUT` of the document. Ctrl/Cmd+Z in the message field is the field's own.
- The static build has no file of the panel. The code is reached only through a loader guarded by `__APP_MODE__ === "server"`, as `features/live/load-live-saving.ts` is; labels of commands that only a server has stay out of `en.ts`.
- Ids of threads and messages are UUID v7 made in the browser, once for a text: Try again sends the same ids, so a lost answer doubles nothing.
- Server e2e tests go in small files `apps/web/tests/server/discussions-<topic>.spec.ts` with their steps in `discussion-steps.ts`; each opens its own page and diagram.
- `live-editor` (#1213) is not merged when parts 1 and 2 run: they touch only files of their own. Part 3 begins once it is in `develop` and merges develop in first; what the parts from 3 on say about the live editor is read against the merged code.
- `presence` may run beside this one from part 3 on: leave `features/presence/`, `features/live/` and the canvas's layers alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-what-a-message-shows.md` | opus | #1228 | Markdown to elements, and nothing in it runs (DS-10.1, DS-10.3, the units of DS-10.2 and DS-10.5) |
| 2 | `part-02-requests-and-state.md` | opus | #1229 | The client for the twelve requests and the state of the panel, against a fake (the state of DS-01.6, DS-02.3, DS-02.6, DS-04.4) |
| 3 | `part-03-the-panel-in-the-preview.md` | opus | #1230 | List, thread, message field and message, first in the design preview (the look of DS-02.3, DS-04.1, DS-06.5, DS-06.6, DS-10) |
| 4 | `part-04-opening-the-panel.md` | opus | #1231 | The tab in the editor, commands, shortcuts and menu items, loaded when first opened (DS-02.1, DS-02.2, DS-07.6, DS-10.6) |
| 5 | `part-05-writing.md` | opus | #1232 | Sending, changing and deleting in the editor, by level (DS-01.6, DS-06.2, DS-06.5, DS-06.6) |
| 6 | `part-06-finding.md` | opus | #1233 | The long list, Show on canvas and the link to a thread (DS-02.3 to DS-02.6) |
| 7 | `part-07-settling-and-reading.md` | opus | #1234 | Resolve, Reopen, Undo, and read once seen (DS-03.5, DS-04.1, DS-04.2, DS-04.4) |
| 8 | `part-08-moves-and-documents.md` | opus | #1235 | The move says what goes along, and a document knows nothing of threads (DS-01.4, DS-01.5, DS-06.7, DM-06.5) |
| 9 | `part-09-keyboard-attacks-and-ready.md` | opus | #1236 | The whole pass by keyboard, attack and slow texts, nothing in public, and the pull request ready (DS-02.7, DS-07.4, DS-10.2, DS-10.5) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 What a message shows (2026-12-28; its tests have only CI to run them)
- [x] Part 2 Requests and state (2026-12-28; its tests have only CI to run them)
- [ ] Part 3 The panel in the preview
- [ ] Part 4 Opening the panel
- [ ] Part 5 Writing
- [ ] Part 6 Finding a discussion
- [ ] Part 7 Settling and reading
- [ ] Part 8 Moves and documents
- [ ] Part 9 Keyboard, attacks, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/discussions-panel`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the design preview has the Discussions tab in the build for a server and in the dev server (`import.meta.env.DEV`), not in the static build. Reason: DS-07.6 wants no file of the panel in it, and the preview is in every build until 1.0.0.
- D3 (2026-12-28, adviser): bare `http` and `https` addresses become links, by the autolink extension of the parser's own family if its license fits and it adds less than 5 kB gzip, else by a small rule of our own. Reason: people paste addresses, and D27 left the way open.
- D4 (2026-12-28, adviser): until messages come in live (RT-03, `discussions-live-and-mails`) the panel reads again when its tab opens, when a thread opens, after an own write and when the page becomes visible again. Reason: a timer would ask for nothing most of the time and goes away in the next but one task.
- D5 (2026-12-28, adviser): text that is not sent stays in memory for each thread and for a new one, and leaving the page with some asks as unsaved changes do. It is not stored in the browser. Reason: a shared computer should not keep what was never sent.
- D6 (2026-12-28, adviser): a thread whose object is not in the diagram shows "Deleted table", "Deleted group" or "Deleted note" without a name, and Show on canvas is disabled. Reason: the last name is stored by `discussion-badges` (DS-05.1).
- D7 (2026-12-28, adviser): the move's answer counts threads in a field of its own, `thread_count`, open and resolved. Reason: `discussion_count` is already the name of the counter of events.
- D8 (2026-12-28, part 2): the ids belong to a text and to what it is about. Sent again unchanged it keeps them; another text or another object gets new ones. Reason: the server answers known ids with what it stored first, so a text changed after a lost answer would be dropped in silence.
- D9 (2026-12-28, part 2): a thread that is gone keeps its unsent text until the person goes back; only then it is forgotten. After an own deletion the panel goes back by itself only when nothing is unsent. Reason: the text can still be copied, and nothing unreachable makes the page ask before it is left.

## Handoff

- Done: parts 1 and 2. Part 1: `features/discussions/message-text/` (`readMessage`, `<MessageText nodes />`,
  `plainBeginning`, `attackTexts`). Part 2: `DiscussionsClient` and the port `DiscussionRequests` in
  `server-api/discussions-client.ts`; in `features/discussions/` `DiscussionsState`, `ThreadState`,
  `MessageDrafts`, `UndoOffer`, `thread-list-pages.ts`, `discussion-problem.ts`, `FakeDiscussions`; words
  in `i18n/discussion-messages.ts`. Nothing imports them in the app yet.
- State: `prettier`, `eslint`, `cargo clippy --all-targets` and `cargo fmt --check` pass. `bun run typecheck`
  names only the four missing WASM modules (not built in this worktree). No test of part 2 has run: CI on
  its head commit is open. New are `discussions-client`, `message-drafts.svelte`, `thread-state.svelte`,
  `discussions-state.svelte` and `fake-discussions`; changed are `message-text` and the Rust test
  `ds_04_3_a_reply_and_a_resolve_at_once_...`.
- CI on part 1 (`7873a23b`): CodeQL failed for a helper in `message-text.test.ts`, fixed. The Rust and
  server jobs passed; `js`, `performance` and both e2e jobs had no result before part 2's push, so part 1's
  Vitest files have not run either.
- For part 3: read the check runs of the head commit first and fix what failed, then merge develop in once
  `live-editor` is there. Make the panel with
  `new DiscussionsState({ requests, makeId: newObjectId, unexpectedAnswer })`; for the preview `requests` is
  `new FakeDiscussions().requestsOf(person, level)`, with `deleteAccount(personId)` for the account that is
  gone and `now` for the times.
- What the components have to do:
  - `shown` is the list, a thread or the new one; `load()` when the panel opens and the page becomes visible.
  - While `draft.sending` is set the field is empty to look at and read-only, and `sendingMessage` stands
    after the messages. After a failure the text is in the field again with `draft.problem`; Try again is
    the same `send()`, `startThread()` or `saveChange()`.
  - `changesOutOfView` and the answer of a thread that is `gone` are offered with Copy text.
  - `showMore()` near the end of the list, and also when `listedThreads` is empty with a `nextCursor`;
    `showMore(true)` only from Try again.
  - `plainBeginning` is called by the list, so the state stays free of the parser (DS-10.6).
- To know: the server cannot list one object's threads, so `listThreadsOf(anchor)` reads on until one comes.
  The summary is only in the client; `discussion-badges` needs it. A 404 shows a thread as gone also when
  the person lost the diagram (part 5). A text over the limits of `is-slow-to-read.ts` shows as typed.
  The time to draw a message in the browser is not measured yet (DS-10.5, part 9).
- Not changed: `ds_06_4_an_answer_at_the_same_moment_...` in `discussion_rights.rs` has the same head start
  of 100 ms that made the other test fail; `hold_diagram` and `wait_for_waiting_writes` of
  `tests/common/test_database.rs` fit it too. On SQLite nothing tells who waits, so there it is still a time.
- Checked by the adviser on part 2 read (the client, the state of the panel and of a thread, the drafts with their ids, the pretend server), nothing to change; its CI ended with the failures part 3 starts from
- Part 3 under way: `ds_06_4_an_answer_at_the_same_moment_...` waits for the waiting writes and not for a time. `isSlowToRead` lets less through (`maximumWork` 600, lines cost by their nesting), so CI's runner stays under 50 ms. The components are there (`discussions-panel.svelte` and what it draws) with the preview's samples; the right panel and the preview wait for `live-editor` (#1213).
- Left: parts 3 to 9.
- Decisions: D1 to D9.
- Files: those above, `crates/dbtablesketch-server/tests/discussion_status.rs`.
- Open questions: none.
