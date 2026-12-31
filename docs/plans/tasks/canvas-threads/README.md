# canvas-threads Threads pinned on the canvas (#1351)

Task B12 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. The owner asked on 2026-12-29 to keep the discussions as they are and to add threads on the canvas itself beside them. A canvas thread is a discussion with a place (decision D36): a Thread tool puts it there, a pin shows it, and a bubble beside the pin holds the thread. A pin is free on the canvas, or connected to a table or a group and moves with it (owner). Server mode only.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-threads part N from docs/plans/tasks/canvas-threads/README.md.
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
| Worktree | `worktrees/canvas-threads` | 2026-12-29 |
| Branch | `feat/canvas-threads` from `feat/assistant-findings` (local) at `9ffb4337` | 2026-12-29 |
| Commits | `<type>:[#1351] summary` | 2026-12-29 |
| Pull request | none yet, see Local only below | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #1351 (DS-11), with DS-12 and DS-13 (numbers in `scripts/roadmap/roadmap-issue-numbers.json`); part sub-issues #1472 to #1478 (label `part`) | 2026-12-29 |
| Criteria | DS-11.1 to DS-11.5, DS-12.1 to DS-12.6 and DS-13.1 to DS-13.6 (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/canvas-threads`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1351] merge develop into feat/canvas-threads"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/canvas-threads/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- DS-01 to DS-10 are Accepted and stay as they are: none of their tests is changed but to add a canvas thread among its own discussions.
- A canvas thread is a thread with a pin, two numbers; it is listed in Threads, a thread without one in Discussions, and none becomes the other (D36). Code and docs say canvas thread, since a discussion is made of a thread too; what people read says Thread, and never comment. Rights, mentions, mails, unread marks, live messages and the public's silence are those of the discussions; nothing of them is written a second time.
- The bubble renders the panel's thread view and state (`features/discussions/thread-view.svelte`, `thread-state.svelte.ts`), and both show one state.
- The static build holds no file and no text of it, and everything of the editor goes through `discussionsInEditor` (`features/discussions/load-discussions-panel.ts`).
- Example people in what somebody looks at are the owner's, in this order: Shibbir, Raihan, Rezaul, Minhaz, Shakib, with `<name>@example.com`. No other names are made up.
- `docs/wiki/` stays as it is; the changelog gets its line in the last part.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends. The last part writes the pull request's description to `~/prefetch/dbtablesketch/canvas-threads/body.md`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-look-in-the-preview.md` | opus | #1472 | The look, with made-up threads (the preview half of DS-11.1, DS-12.1 and DS-12.3) |
| 2 | `part-02-stored-pins.md` | opus | #1473 | `pin` in the requests and answers of discussions (DS-11.3, the Rust half of DS-13.2 and DS-13.3) |
| 3 | `part-03-placing.md` | opus | #1474 | The Thread tool in the editor, by pointer and by keyboard (DS-11.1, DS-11.2, DS-11.4, DS-11.5) |
| 4 | `part-04-bubble.md` | opus | #1475 | Reading and answering beside the pin and in a tab of its own, live (DS-12) |
| 5 | `part-05-staying-in-place.md` | opus | #1476 | Moved, deleted and brought back objects, connecting by drop and by menu (DS-13.1 to DS-13.3) |
| 6 | `part-06-many-pins.md` | opus | #1477 | Gathered pins, the switch, and the speed with 500 (DS-13.4 to DS-13.6) |
| 7 | `part-07-whole-and-ready.md` | opus | #1478 | The way of two people and a guest, axe, the texts, the pull request ready |
| 8 | `part-08-in-the-preview-too-and-ready.md` | opus | #1488 | The preview moves and connects pins as the editor does, every test run, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 The tool, a pin and a bubble in the design preview (2026-12-31, local only: its tests have not run, see Handoff)
- [x] Part 2 Pins on the server (2026-12-31, not pushed: its tests have not run, see Handoff)
- [x] Part 3 Placing a thread (2026-12-31, not pushed: its tests have not run, see Handoff)
- [x] Part 4 The bubble and the Threads tab (2026-12-31, not pushed: its tests have not run, see Handoff)
- [x] Part 5 Free and connected pins (2026-12-31, not pushed: its tests have not run, see Handoff)
- [x] Part 6 Many pins, and hidden ones (2026-12-31, not pushed: its tests have not run, see Handoff)
- [ ] Part 7 Keyboard, the whole way, and ready
- [ ] Part 8 The same in the design preview, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/canvas-threads`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the pins come with the discussions' summary and not by a route of their own. Reason: DS-03.7 allows the editor one request, and the summary is read again after every live event already.
- D3 (2026-12-29, adviser): the place of a pin is worked out by one pure function from the object's box, the stored place and the zoom, beside `badge-places.ts`. Reason: the drawing, the gathering, the bubble and Show on canvas need the same answer, and it can be tested without a browser.
- D4 (2026-12-29, adviser): badges give way to pins: a pin is an obstacle for `placeBadges`, never the other way round. Reason: a person chose the pin's spot, and a badge has five places.
- D5 (2026-12-31, part 1): the tests of the preview are in `apps/web/tests/server/`, not in `tests/e2e/`. Reason: the build that `tests/e2e` opens has no canvas threads (DS-13.5), as with the preview of the discussion badges. `tests/e2e/canvas-threads-static.spec.ts` checks that it has none.
- D6 (2026-12-31, part 1): the tool, the pins, the button and the tab show in the preview only with `?show=threads`. Reason: the pixel comparisons hold the plain preview against the real canvas, which has none of them yet. The part that gives the real canvas each of them settles where the preview shows it.
- D7 (2026-12-31, part 1): the bubble is 320 pixels wide and at most 440 high, and right of the pin, else left, else above or below where there is more room. A thread needs a canvas of 700 by 256 pixels, or of 336 by 546; on a smaller one it opens in the Threads tab. Reason: from 700 on one side always has room, and otherwise a height of 240 is left above or below.
- D8 (2026-12-31, adviser): a pin has the color its person has while they are here (RT-02.9), and one worked out from their `user_id` while they are not, the same for everybody and on every visit; a deleted account has the first. The editor works it out, and the server sends only who started the thread. Reason: beside a pointer the pin must not have another color, and colors by joining say nothing of who is away.
- D9 (2026-12-31, part 2): a pin is at most 10,000,000 units from the zero it counts from, to each side. Reason: DS-11.3 wants a bound and the core has none for tables, which may be at any finite place.
- D10 (2026-12-31, part 2): Mark all as read for canvas threads has a mark of its own, the column `canvas_threads_read_before`. Reason: `read_before` is one count for the whole diagram, so marking one tab would mark the other too.
- D11 (2026-12-31, part 2): answers give `pin` and `last_spot` side by side, and the editor takes `last_spot` while its document lacks the object. Reason: the server does not read the document for an answer, as with `last_anchor_name` (D27).
- D12 (2026-12-31, part 3): after C a pin shows at once where Enter would put one, on the name of the one selected table or group, on a selected note, or in the middle of the view, and it goes when the pointer moves over the canvas. A step of the arrow keys is 12 units, more below 100% so that it shows, and four times that with Shift. The preview does not have it. Reason: DS-11.5 needs a pin to be seen before Enter, and whoever uses the pointer sees what the preview shows.
- D13 (2026-12-31, part 3): a pin on a sticky note is free also where the note lies in a group, on both canvases. The preview connected it to the group. Reason: D36 says that a pin over a note is free, so that was a slip of part 1.
- D14 (2026-12-31, part 3): the tool is chosen only once its code is loaded. Reason: until then a click would select what is under it.
- D15 (2026-12-31, part 3): typed text has a draft of its own (`drafts.newCanvasThread`), beside that of a new discussion. When the level becomes view it stays in the bubble to be copied, as in the panel.
- D16 (2026-12-31, part 4): the canvas threads have a `DiscussionsState` of their own (`kind: "canvas_thread"`), which the Threads tab and the bubble share, with the bubble's thread in `threadBesidePin`. Both show one `ThreadState` when they show the same thread, and it is left once neither does. The preview does the same now.
- D17 (2026-12-31, part 4): a link has the same address for both kinds, and the numbers of the summary say which it is: a thread among `canvas_threads` opens at its pin, anything else in the Discussions tab. Reason: mails and Copy link stay as they are, and no request is added.
- D18 (2026-12-31, part 4): a list is not read for live events before its tab was opened once, and it leaves out what is told of threads of the other kind. Reason: opening a pin would otherwise read a list that nobody looks at.
- D19 (2026-12-31, part 4): a canvas thread without a place on the canvas, as on a group without tables, opens in the Threads tab, as in a window that is too narrow.
- D20 (2026-12-31, part 5): the point of a dragged pin is at the pointer, so it goes to what the pointer is over. A drop outside of the canvas puts it back. A pin of several threads is not dragged: its threads are opened from the list and moved by their menu. Reason: nobody could tell which of them a drag means.
- D21 (2026-12-31, part 5): when an object is deleted its pin stays where this editor drew it last (`seen-spots.ts`), and the server's `last_spot` counts only for whoever did not see it. Reason: the server's spot comes later and does not know of Keys only or Show comments, so the pin would jump. Without either spot the pin is not shown.
- D22 (2026-12-31, part 5): a moved pin shows at its new place at once, and an answer of the summary that was asked for before the server had stored the move does not put it back. Of several moves in a row only the last one that waits is sent.
- D23 (2026-12-31, part 5): Connect to takes a click anywhere on a table, also on a column, and on the empty part of a group, as the Thread tool does. A note, the empty canvas and a group without tables do nothing. While something is chosen the bubble is hidden and clicks go through the pins.
- D24 (2026-12-31, part 5): the menu at the pin (D36) is that of the bubble: a right-click, or the menu key, opens the bubble with its menu. Reason: what the menu offers depends on the messages, which are read with the bubble.
- D25 (2026-12-31, part 5): the pin of a group without tables stays off the canvas and its thread opens in the Threads tab (D19). Disconnect puts such a pin in the middle of the view.
- D26 (2026-12-31, part 6): a pin that would cover one before it joins that one and stands at its spot. A click zooms in until all of them are apart where they fit in the view, else until the first ones are. Pins that 200% does not part are listed as those at one spot. A right-click does the same. Both canvases gather. Reason: the first pin keeps its spot and the focus, and no pin is without a way to it.
- D27 (2026-12-31, part 6): while the pins are hidden, a thread that is open in the Threads tab shows its own pin too, not only one that is open beside it. The preview shows only the latter. Reason: Show on canvas would otherwise move the canvas to nothing.
- D28 (2026-12-31, part 6): choosing the Thread tool turns Show threads on, and that is remembered as a click on it is. The preview uses the editor's own remembered switch now.
- D29 (2026-12-31, part 6): a dragged pin joins no other until it is dropped, and badges keep clear of where it was.

## Handoff

- Done: part 1 (the design preview: `/d/online-shop?show=threads`), part 2 (the server), part 3 (the Thread tool in the editor), part 4 (the bubble and the Threads tab), part 5 (moving, connecting and freeing pins, and staying in place) and part 6 (gathered pins, Show threads, and the speed). Part 6 is committed and not pushed; parts 1 to 5 are on GitHub without a pull request, so no CI has run.
- Part 6: pins that would cover each other are one, and a click or Enter parts or lists them. Show threads is in the canvas controls, the View menu and the palette, and is remembered. Badges keep clear of pins (D4). The badges, the pins, the bubble and a new thread share one `DrawnPlaces` for each canvas, so nothing is worked out twice, and a drag no longer builds the list of objects at every step. No Rust changed.
- Checked in part 6: `bun run check`. By hand in Chrome, the editor on the dev server with a stand-in for the API, without a live connection: parting by click and by Enter with the focus kept, the list at one spot, a pin held over another and dropped on it, Reopen of a resolved one, the switch by its button and the palette, a reload, a thread opened in the tab, by a link and freed while the pins are hidden, the tool, and gathering in the preview. Not seen anywhere yet: badges that make room for a pin, the View menu's item, dark, a pinch, two people live, the pictures and views of DS-13.5, touch.
- The speed, on the laptop and the dev server, so no replacement for CI: with 500 pins (200 on tables) on 2,000 tables a pan at 100% and 35%, two zoom steps out and back, and a dragged pin at 35% had frames like those with the pins hidden. One pan at 35% with the pins shown, of eight, had one task of 52 ms; the others had none over 50 ms. Look at that one in the performance job first. Gathering 500 pins takes about 0.25 ms.
- The sizes, measured on a local build: the Discussions panel 43,045 bytes (budget 51,000), the first load 180,712 and the total 1,129,837, all within their budgets. **The assistant's panel is over its own: 52,688 of 45,000 bytes.** It was 52,689 on the commit before part 6, so it is not from this part; whether it is from this branch or from its base was not looked at. The size check of the server build fails until it is made smaller or its budget is raised.
- Tests of part 6 that have not run yet: `tests/server/canvas-threads-many.spec.ts` (DS-13.4), `canvas-threads-hidden.spec.ts` (DS-13.5), `canvas-threads-loading.spec.ts` (DS-13.6), two new ones in `canvas-threads-preview.spec.ts`; `tests/performance/canvas-threads-speed.spec.ts` (DS-13.6); in `src/lib/` `features/canvas-threads/gathered-pins.test.ts` and new ones in `editor-discussions.svelte.test.ts`, `thread-tool.svelte.test.ts` and `layout-state.svelte.test.ts`. `discussions-badges-hidden.spec.ts` (DS-08) and `discussions-nowhere-in-public.spec.ts` (DS-07.4) have a canvas thread among theirs now. Changed under them: every test of the badges, the bubble, the tool and the drag, and those that count the buttons of the canvas controls on a server.
- Part 5: a pin is dragged onto a table, a group or the empty canvas; Connect to and Disconnect are in the menu of the bubble and of the Threads tab. No Rust changed.
- Checked in part 5: `bun run check`. By hand in Chrome, the editor on the dev server with a stand-in for the API, without a live connection: a drop on a table with its mark, Escape, a refusal, Connect to by a click, by Enter and in the Tables list, Disconnect, the right-click, where the focus is afterwards, a table that is dragged, collapsed, deleted and brought back by Undo, and the tab with a deleted table. This found two mistakes, both corrected: Disconnect sent more than `x` and `y`, and the focus did not come back into the bubble. Not seen anywhere yet: two people live, a restored version, a save by `PUT`, a dragged group, auto layout, a drop on a group or a note, a level or a connection that ends during a drag, touch, the optimized view.
- Tests of part 5 that have not run yet: `tests/server/canvas-threads-places.spec.ts` (DS-13.1, DS-13.2, DS-12.5 with an object that somebody else deleted), `canvas-threads-moving.spec.ts` (DS-13.3); in `src/lib/features/canvas-threads/` `move-pin.svelte.test.ts` and new ones in `threads-on-canvas.test.ts`; new ones in `discussion-summary.svelte.test.ts`, `editor-discussions.svelte.test.ts` and `discussions-client.test.ts`. One in `canvas-threads-bubble.spec.ts` was changed: with comment the bubble has a menu now. Changed under them: `choosing-input.ts`, `choosing-line.svelte`, `attach-mode.svelte.ts` and `discussion-summary.svelte.ts`, so `discussions-attaching.spec.ts` counts too. No test has the optimized view.
- Part 4: a click or Enter on a pin opens its thread beside it, several at one spot as a list first, and Send opens the new one there. The Threads tab, View > Threads, its entry in the palette, its unread number, Show on canvas and links work. Move names the threads too.
- Checked in part 4: `bun run check` (format, lint and types). By hand in Chrome, the editor on the dev server with a stand-in for the API, without a live connection: opening, one draft in bubble and tab, sending, Resolve in both, one read mark, the focus after closing, two threads at one spot, a thread that was deleted meanwhile, both kinds of link, a new thread by the toolbar, the way into the tab at 330 pixels with typed text, Show on canvas, five tabs at 640 and 330 pixels. The preview once more. Not seen anywhere yet: two people live, the mention menu in the bubble, dark, six tabs (with AI).
- Tests of part 4 that have not run yet: `tests/server/canvas-threads-bubble.spec.ts` (DS-12.1, DS-12.2, DS-12.3, DS-11.4 with view, DS-10.2), `canvas-threads-live.spec.ts` (DS-12.4), `canvas-threads-tab.spec.ts` (DS-12.5, DS-12.6); in `src/lib/features/canvas-threads/` `canvas-threads-state.svelte.test.ts`, `open-canvas-thread.svelte.test.ts` and a new one in `thread-tool.svelte.test.ts`; new ones in `editor-discussions.svelte.test.ts`, `discussions-client.test.ts` and `diagram-place-client.test.ts`. Changed under them: `discussions-state.svelte.ts`, `live-discussions.svelte.ts`, `thread-view.svelte`, `message-view.svelte` and `discussions-tab.svelte`, so every test of the discussions counts, and those of the preview's threads. The tests in `discussions-attacks.spec.ts` are the same, with their helpers in `thread-attack-steps.ts`.
- Part 3: the toolbar, C and the palette choose the tool; a click, or Enter, puts a pin with the field beside it; Send stores it. Below comment nothing of it is there. The pins have the colors of D8.
- Checked in part 3: `bun run check`. By hand in Chrome, the editor on the dev server with a stand-in for the API, without a live connection: a click on a table, a group and a note, a drag from a table and from a group's name, Escape, typed text with a click elsewhere, the keyboard way, the offer of DS-05.5, and view. Not seen anywhere yet: a level that changes while the tool is chosen, a guest, touch, tables drawn as rectangles.
- Tests of part 3 that have not run yet: `tests/server/canvas-threads-placing.spec.ts` (DS-11.1, DS-11.2, DS-11.4, DS-11.5, DS-05.5), a new one in `canvas-threads-preview.spec.ts` (DS-11.2); in `src/lib/features/canvas-threads/` `thread-tool.svelte.test.ts`, `pin-colors.test.ts`, `threads-on-canvas.test.ts` and the new ones of `pin-places.test.ts`; new ones in `discussed-boxes.test.ts`, `editor-discussions.svelte.test.ts` and `discussions-client.test.ts`. Changed under them: `choosing-input.ts` (`discussions-attaching.spec.ts`), `removed-objects.ts` and `present-people-list.ts` with their tests.
- Part 2: `POST .../discussions` and `PUT .../anchor` take `pin`; answers and events have `pin` and `last_spot`; the summary has `canvas_threads` and `unread_canvas_thread_count`; the list and Mark all as read take `kind`, `canvas_thread`; the move's outlook has `canvas_thread_count`. The fields are written down in `docs/plans/09-core-interface.md`, Discussions on the connection.
- Checked in part 2: `cargo check` (with the changed test files), `cargo clippy`, `cargo fmt --check`, `bun run check`. The migration and the changed statements but one were run by a script on an empty SQLite database, nothing of it on PostgreSQL. That one is the list of one object, which differs from the list by its condition alone.
- Tests of part 2 that have not run yet, on either database: `tests/discussion_pins.rs` (DS-11.3, DS-12.6, DS-13.2, DS-13.3, DS-13.6), those in `features/discussions/pin.rs`, DS-12.6 in `tests/discussion_mails_waiting.rs`. Changed for the new fields: `discussion_threads.rs`, `discussion_reading.rs`, `discussion_marks.rs`, `diagram_moves.rs`, `discussion_deleted_objects.rs`, `live-messages.json` with `live.test.ts` and `messages.rs`; `discuss_library` has a canvas thread among its five, for `discussions_in_public.rs` (DS-07.1) and `discussions_in_documents.rs`. The core's `link_layout.rs` gives the box of a group from `geometry.rs` now, so its tests count too.
- Tests of part 1 that have not run yet: `src/lib/features/canvas-threads/pin-places.test.ts`; `tests/server/canvas-threads-preview.spec.ts` (DS-11.1, DS-12.1, DS-12.3), `tests/server/design-parity-canvas-threads.spec.ts` (pictures at 100%, 50% and 25%), `tests/e2e/canvas-threads-static.spec.ts` (DS-13.5). Also those of the discussions' panel, since `thread-view.svelte`, `thread-list.svelte`, `discussions-panel.svelte` and `delete-discussion-dialog.svelte` were changed, and the size check of the Discussions panel.
- The migration is `0029_canvas_threads.sql`. `0028` is `0028_user_avatars.sql` of `feat/profile-photo`, so this branch has a gap until that one is in `develop`.
- Checked by the adviser on the commit f2c6a083 (part 6), read against DS-13.4 to DS-13.6 and DS-08, with the gathering, the shared places, the switch and what shows while pins are hidden: nothing was found. No test of it has run.
- Left: parts 7 and 8.
- For part 7, from part 6: the changelog has no line for canvas threads yet, and `website/lib/landing/feature-comparison.ts` no row. The generated files in `apps/web/src/lib/core/wasm-modules/` (not in git) had been formatted, which broke the local build; the line with `new URL` has its quotes back. Run Prettier from the root of the repository, since from `apps/web` it formats those and the templates too.
- For part 7, from part 5: the design preview has no drag, no Connect to and no right-click on a pin, only the look of a held pin (`?show=threads-connecting`).
- Decisions: D1 to D29.
- Files: part 6 has `gathered-pins.ts` and `threads-view-commands.ts` (was `threads-tab-command.ts`) in `apps/web/src/lib/features/canvas-threads/`, and `drawn-places.svelte.ts` and `canvas-switch.ts` in `apps/web/src/lib/features/canvas/`. part 5 has `move-pin.svelte.ts`, `pin-drag.ts`, `seen-spots.ts` and `threads-on-canvas.ts` in `apps/web/src/lib/features/canvas-threads/`, with `thread-pins-on-canvas.svelte` and `discussion-summary.svelte.ts`. Part 4 has `apps/web/src/lib/features/canvas/open-thread-on-canvas.svelte`, in `apps/web/src/lib/features/canvas-threads/` `open-canvas-thread.svelte.ts`, `canvas-threads-tab.svelte` and the command of the tab, and in `apps/web/src/lib/features/discussions/` `loaded-panel.svelte` with the changed state files. Part 3 has `apps/web/src/lib/features/canvas-threads/` (`thread-tool*`, `pin-colors.ts`, `threads-on-canvas.ts`), `new-thread-on-canvas.svelte` and `thread-pins-on-canvas.svelte` in `apps/web/src/lib/features/canvas/` with `canvas-view.svelte` and `diagram-canvas.svelte`, and `editor-discussions.svelte.ts`. Part 2 has `crates/dbtablesketch-server/src/features/discussions/` (`pin.rs` is new), `crates/dbtablesketch-server/src/infrastructure/db/discussion_sql.rs` and both adapters, `crates/dbtablesketch-core/src/geometry.rs`. Part 1 has `apps/web/src/lib/features/canvas-threads/`, `apps/web/src/lib/features/discussions/thread-words.ts`, `apps/web/src/lib/i18n/canvas-thread-messages.ts` and `canvas-thread-command-messages.ts`, and in `apps/web/src/lib/features/design-preview/` the files with `preview-canvas-thread`, `preview-thread` and `load-preview-canvas-threads`.
- Open questions: none.
