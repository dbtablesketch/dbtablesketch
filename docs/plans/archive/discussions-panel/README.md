# discussions-panel Discussions in the editor (#177)

Server mode only (decision D27). The Discussions tab of the right panel: starting a thread on a table, a group, a note or the whole diagram, reading and answering, resolving, changing and deleting, and what a message's text can hold. The server has every request since `discussions-server` (`docs/plans/archive/discussions-server/README.md`). Badges, deleted objects and attaching elsewhere are `discussion-badges`; what comes in live, mentions and mails are `discussions-live-and-mails`.

The work is nine parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue discussions-panel part N from docs/plans/archive/discussions-panel/README.md.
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
- [x] Part 3 The panel in the preview (2026-12-28; its tests have only CI to run them, and nobody has looked at it in a browser)
- [x] Part 4 Opening the panel (2026-12-28; its tests have only CI to run them)
- [x] Part 5 Writing (2026-12-28; its tests have only CI to run them)
- [x] Part 6 Finding a discussion (2026-12-28; its tests have only CI to run them)
- [x] Part 7 Settling and reading (2026-12-28; its tests have only CI to run them)
- [x] Part 8 Moves and documents (2026-12-28; its tests have only CI to run them)
- [x] Part 9 Keyboard, attacks, and ready (2026-12-28; the pull request is marked ready once every check on the head commit has passed)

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
- D10 (2026-12-28, part 4): the panel has a budget of its own in the build for a server, `discussionsPanelGzipBytes`, 40,000: 36,210 bytes measured plus about 10%, up to the next kB. Reason: DS-10.6; the app's total counts the static build, which has none of it.
- D11 (2026-12-28, part 4): Discuss the diagram on the empty canvas is about the diagram also while an object is selected; Ctrl/Cmd+Shift+; then stays about the object, so the item shows the key only when both do the same. Reason: the menu says what it does.
- D12 (2026-12-28, part 4): with several objects selected New discussion in the panel is disabled too, with the sentence below it. Reason: it names what is selected, and there is no one object to name.
- D13 (2026-12-28, part 5): the budget of all JavaScript is 1,040,000. Reason: CI measured 1,030,142 of 1,030,000 on `1be647b1`, and part 5 stays at 1,030,153; `presence` raised it to the same number for its own growth, and whoever merges second adds both up.
- D14 (2026-12-28, part 5): before a thread about an object goes out, the panel waits for what leaving the editor waits for: every change confirmed while live, else a save when autosave is on. With autosave off nothing is saved for it, and the server's reason shows. Reason: Send must not save what the person did not want saved.
- D15 (2026-12-28, part 5): once the access ended or another account signed in, the panel reads and writes nothing by itself, says why, and offers unsent text to be copied. After Reload another person gets a panel of their own; the same person who signs in again keeps theirs. Reason: nothing typed by one person may go out in another's name.
- D16 (2026-12-28, part 5): unsent text is asked about before unsaved changes, in a question of its own (Cancel, Leave). Reason: no save keeps it.
- D17 (2026-12-28, part 6): Show on canvas does what the design preview does: a table or a group comes to the middle at the zoom there is, and a note fills the view. Reason: CV-19; until now the editor zoomed to all three.
- D18 (2026-12-28, part 6): "in a collapsed group" (DS-02.4) is a group that is closed in the Tables list, or that a file says is collapsed. Reason: the canvas draws no group collapsed (GR-03.2, GR-08 dropped), so nothing has to be opened there.
- D19 (2026-12-28, part 6): `?discussion=` is taken off the address once it was read, as `?table=` is, so a reload opens the diagram alone. What is no UUID goes into no request and shows the sentence of a deleted one. Reason: the link says where to go once, and an address can hold anything.
- D20 (2026-12-28, part 6): with Shift held, punctuation typed at its US position belongs to the shortcut that names Shift, elsewhere to the plain one. Reason: Playwright and macOS with Cmd say ; there, and a German Shift+, stays Mod+;.
- D21 (2026-12-28, part 7): who resolved a discussion and when stands in the discussion, not in its row of the Resolved tab. Reason: the list's answer has no such field, and the row shows the newest message as DS-02.3 says.
- D22 (2026-12-28, part 7): a message is seen when its end is in view, not all of it. Reason: one that is higher than the panel could never be read otherwise.
- D23 (2026-12-28, part 9): a button whose request runs is `aria-disabled`, not `disabled`, and Send moves the focus into the field. Reason: a disabled button loses the focus, and the keyboard would begin anew at the top of the page.
- D24 (2026-12-28, part 9): Esc in the field of a changed message gives the change up only when the field is empty. Reason: DS-02.7 keeps text on Esc, and Cancel is beside it.
- D25 (2026-12-28, part 9): an own message is announced as "Message sent", one of somebody else with the name and its beginning. Reason: the person knows what they wrote, and only has to hear that it arrived.
- D26 (2026-12-28, part 9): the budget of all JavaScript is 1,046,000. Reason: with `presence` merged the static build needs 1,040,574, over the 1,040,000 both had set, and the plan gives about 5 kB on top.

## Handoff

- Done: part 9, and with it the plan. By keyboard (D23 to D25), attack, slow and wide texts, nothing in public, the
  whole way of a guest and the owner, the changelog and `11-ui-architecture.md`.
  - `message-announcer.ts` says what came into the open thread. In the attack test the messages and table names are
    stored, and the author names are put into the server's answers.
  - `discussions-nowhere-in-public.spec.ts` has the marked place for the badges in `expectNoDiscussions`.
  - `presence` (#1243) is merged in, both sides kept. `makeGuest` comes from its `guest-steps.ts`, and the double in
    `access-steps.ts` is gone. In the preview at 1,024 pixels the avatars and the Discussions tab stand side by side.
- Sizes, built here after that merge: all JavaScript 1,040,574 of 1,046,000 (D26). The panel was 38,847 of 40,000 before it.
- CI of `97574683`, before that merge: every job passed, `acceptance` still waited. All tests of part 9 passed at the
  first run. Flaky: DS-02.6, the list of 500, had one task of 51 ms of the 50 allowed and passed on the retry.
- CI is open on the head commit, which has the merge. Its checks decide about `gh pr ready` and the merge.
- Done: parts 1 to 8. Part 8, moves and documents:
  - `GET .../place` answers `thread_count` too, open and resolved, counted by rows in the snapshot that counts who
    loses access (`COUNT_THREADS` in `diagram_move_sql.rs`), also for the place the diagram is in. The dialog
    says it with `discussionsGoAlong`, nothing for none. `DiagramPlaceClient` refuses an answer without it.
  - `downloadEveryFormat` answers the files by format. DS-01.5 compares them byte for byte, but for the zips, whose
    entries have the time of the export in headers and names: there the names without it and the texts.
    A copy is compared without its ids and times; thumbnail and share image are the same bytes.
  - DS-01.4 renames a table, a group and a note on the canvas, and in the code. The Rust tests of DS-01.4 and
    DS-01.5 were there since `discussions-server`.
- Part 7, settling and reading:
  - Read once seen: `whenSeen` in `seen-messages.ts` watches the end of the newest message with an
    `IntersectionObserver` and `visibilitychange`; `thread-view.svelte` attaches it anew after every reading, so a
    mark that failed goes out again then. `ThreadState.markRead` sends each message once. Nothing is marked once
    the access ended or another account signed in (`isMarkingRead`, D15).
  - Resolve, Reopen, Undo for 10 seconds, the hint before an answer and Mark all as read were there since parts
    2 and 3; now Undo is offered only when the server's answer says resolved, and all of it has server tests.
- Part 6, finding a discussion:
  - The long list: `shell/window-with-kept-row.ts` (was `users/user-list-window.ts`, now used by both lists) says
    which rows are drawn, `thread-list-window.ts` has the heights, and `ThreadListPlace` in
    `thread-list-place.svelte.ts` the scroll place, the measured heights and the row with the focus. The panel
    holds it, so Back returns to the same place. When rows are measured, the first one in view stays put.
  - Show on canvas: `showDiscussedObject` in `diagram-editor.svelte` (D17, D18).
  - The link: `discussion-address.ts` (no words, read before the panel is loaded), `copy-discussion-link.ts`,
    `followAskedAddress` in `shell/asked-address.svelte.ts` (also under `followShowOnCanvas` now), and
    `EditorDiscussions.showThread(threadId)`, which opens the tab with a thread from anywhere (D19).
    `isNewThreadFocusWanted` is `isFocusWanted` now.
- How it hangs together: `discussionsInEditor` in `load-discussions-panel.ts` is undefined in the static
  build, and everything of the editor goes through it; the preview has `createPreviewDiscussionsAccess`.
  Do not import from `features/discussions/` in `diagram-editor.svelte` directly. The canvas menu gets its item
  through `canvas.callbacks.findDiscussMenuItem`. `DiscussionsState.askForNewThread(anchor)` and
  `askForThread(threadId)` open something from outside. The panel reads again when `openCount` changes.
- State: format, lint and type checks and clippy pass here. `presence` (#1243) is not merged yet, so its size was
  not added up (D13). Nobody has looked at the
  windowed list or the reading marks in a browser.
- Sizes, built here before the code block's fix: the panel 38,089 of 40,000. The static build has none
  of part 7; it was 1,030,065 of 1,040,000 (D13) in part 6.
- CI of `15e59e9f`, where part 8 began: every check passed (`acceptance` still ran), the tests of part 7 and the rest
  of the axe test of `discussions-preview` among them, so nothing had to be fixed.
- CI: open on the head commit. Never run yet, from part 8: the two `ds_06_7` and the changed `dm_06_*` tests in
  `diagram_moves.rs`, `tests/server/discussions-in-documents.spec.ts`, the two tests of DS-06.7 in
  `move-diagram.spec.ts`, the one in `dashboard-move-preview.spec.ts` and the cases in
  `diagram-place-client.test.ts`.
- Known gaps: Mark all as read is disabled when nothing unread is among the discussions loaded in the tab that
  shows, also when the other tab has some; the summary's number comes with `discussion-badges`.
  Without a live connection nobody notices that another account signed in, so the panel keeps the first person's id until the page is loaded again, and a lowered level shows only as the server's refusal. The
  toast of Ctrl/Cmd+Shift+; says "Ask for comment access" also when the access ended. A link to a resolved
  discussion opens it, and Back leads to the Open tab. The design preview does not follow `?discussion=`: its
  discussions have new ids after every load.
- To know: on a French keyboard Ctrl+; opens the panel, but no key gives New discussion; the menu, the palette
  and the panel's button do it. `discussions-many` starts 500 discussions through the API, one after another.
- Checked by the adviser on the number of threads, the dialog and the preview read, nothing to change; 36 checks had passed and 7 still ran
- Left: nothing in this plan. DS-07.4 is ticked after `discussion-badges`.
- Decisions: D1 to D26.
- Files: those above, `tests/server/discussion-steps.ts` (discussions through the API, `storedStatus`, `listTab`,
  `resolveThroughApi`).
- Open questions: none.
