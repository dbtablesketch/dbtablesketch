# large-diagram-pictures Pictures that stop nobody (#1245)

Task B1 of the building order (`docs/plans/03-feature-scope.md`), with one repair beside it. On a server the editor draws a thumbnail after a save, which stops the page of a diagram with 2,000 tables for about 2.7 seconds (#1245). And a control of the canvas that is out of view probably stays there when the keyboard reaches it (#1097).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue large-diagram-pictures part N from docs/plans/tasks/large-diagram-pictures/README.md.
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
| Worktree | `worktrees/large-diagram-pictures` | 2026-12-28 |
| Branch | `feat/large-diagram-pictures` from `origin/develop` at `87ba901b`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#1245] summary` | 2026-12-28 |
| Pull request | #1268 (draft; part 4 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #1245 (PF-04) and #1097; part sub-issues #1264 to #1267 (label `part`) | 2026-12-28 |
| Criteria | PF-04.1 to PF-04.4; DM-01.6, SH-04.2, SH-04.4, RT-07.8 and TH-04 stay true (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/large-diagram-pictures`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1245] merge develop into feat/large-diagram-pictures"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/large-diagram-pictures/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing here changes what the app does or looks like. Both pictures look as before (PF-04.2).
- No speed limit is raised, no try is added and no test is skipped: only the owner changes a limit.
- `discussion-badges` runs beside this one: leave `features/discussions/` and the server alone, and change `diagram-editor.svelte` and `canvas-view.svelte` only where the part file says so.
- Never change the design preview: the real canvas follows it.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. Parts 1 and 2 measure, so they do wait for the `performance` job of their pushes. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-what-stops-the-page.md` | opus | #1264 | A speed test on a server's diagram that shows the pause, and its causes by name (#1245) |
| 2 | `part-02-drawn-in-steps.md` | opus | #1265 | Neither picture makes a task over 50 ms at 2,000 tables (PF-04.1) |
| 3 | `part-03-same-picture-right-revision.md` | opus | #1266 | Proof that both pictures look as before, show their revision and may fail in silence (PF-04.2 to PF-04.4) |
| 4 | `part-04-controls-by-keyboard.md` | opus | #1267 | A focused control of the canvas is in view on both pages, and the pull request ready (#1097) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 What stops the page
- [ ] Part 2 Drawn in steps
- [ ] Part 3 The same picture, of the right revision
- [ ] Part 4 Controls the keyboard reaches, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/large-diagram-pictures`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the thumbnail is drawn as the share image is, in layers with a pause before each, unless part 1 finds that a worker can draw the same with its fonts in each browser and is clearly better. Reason: the code is there and tested (`diagramSvgLayers`, `rasterizeSvgLayers`), and an SVG becomes pixels through an `Image`, which a worker does not have.
- D3 (2026-12-28, adviser): this task runs beside `discussion-badges`, though the building order lets lane B finish that first. Reason: the two share no file but `canvas-view.svelte` and `diagram-editor.svelte`, and the next beta gains from it.
- D4 (2026-12-28, adviser): leaving the editor waits for no idle moment: from `flush` on the pauses are only the next task. Reason: the person waits then, and nobody types.
- D5 (2026-12-28, adviser): #1097 is tried first, on both pages. If the real canvas does bring the control into view, the test stays and nothing else changes. Reason: the issue was read from the code.
- D6 (2026-12-28, part 1): D2 stays: the thumbnail is drawn in layers on the page. Reason: a worker of Chromium draws a simple card with the pixels of the SVG at full and at half size, but it cannot read an SVG and has no `Image`, so every card, line, group and note would have to be written a second time as canvas calls, and at a tenth of the size the pixels already differ from the SVG's. No step of painting a share image's layer was over 36 ms.
- D7 (2026-12-28, part 2): leaving the editor still waits until the thumbnail is drawn, not only until `render.get` is answered. Reason: the dashboard asks for its list as soon as it opens, and would show the old thumbnail if the new one were sent after that. The wait is short, since the pauses are then only the next task (D4).
- D8 (2026-12-28, part 2): both pictures read a diagram of over 250 tables in parts (`CoreSession.renderInParts`), all of one revision, and whole when changes keep coming. Reason: unpacking the one answer took 25 to 87 ms while somebody works.
- D9 (2026-12-28, part 2): a share image over 5 MiB makes the next one begin at the size that fitted, while the diagram has the same size and no fewer objects. Reason: nothing else says beforehand how large a PNG gets, and a fresh page still draws the first one twice.
- D10 (2026-12-29, part 2): the layers stay images of the page. Releasing each image, using one again, layers of a quarter and a sandboxed frame were tried on the real page: the first two leave as many documents behind, the third takes twice as long and the frame makes long tasks of up to 188 ms. Reason: what helps is to draw less, so a share image that a newer save overtook is stopped at its next step, and the next one begins after 2 seconds without a change.
- D11 (2026-12-29, part 2): the speed test counts for the pictures all of a long task that no script of the editor's own (the core's messages, the pointer, frames) explains. Reason: PF-04.1 is about tasks that come from the pictures, and the same work without them is logged beside it.

## Handoff

- Under way: part 2. On `d978740c` the private diagram has no task over 50 ms at all; the public one had some in unpacking the core's answer (87 ms), now read in parts, and in painting (52 ms), now in smaller layers. Waits for the `performance` job.
- Done: part 1. `apps/web/tests/performance/pictures-speed.spec.ts` types alone in the 2,000-table text on the server build until the thumbnail is sent, and in a public diagram until the share image is sent too. It prints the long tasks, their causes and their scripts, and fails on no number. With `budget.longestTaskMilliseconds` (50) it would fail today: the longest task was **2,563 ms** (private) and **2,612 ms** (public).
- The numbers are from the `performance` job of `b915f7ae` (run 52308140748), one run each. The temporary worker probe of that commit is removed again; it made the `js` job fail there.
- Causes of the thumbnail, the largest first (private / public). They come in two tasks: the first (694 / 651 ms) is the answer, the planning and the writing, the second (2,563 / 2,612 ms) the rest.
  1. Decoding the SVG: about 1,410 / 1,430 ms of the second task, with no script of ours in it.
  2. Painting it on 265 by 398 pixels: 910 / 936 ms.
  3. Writing the SVG: 334 + 264 / 282 + 275 ms. One of the two is only for the size.
  4. The file (`convertToBlob`): 242 / 245 ms at its start on the page, 268 ms in all.
  5. Unpacking the answer of `render.get`: 25 / 22 ms. Under 50 ms, so it need not be asked for in parts.
  6. Planning: 2 to 4 ms each time, so the size can be asked for from the plan alone.
  7. Reading the pixels: the thumbnail does not do it today.
- Causes of the share image: its layers made no task over 50 ms (decoding is waited for in 608 small ones; painting at most 19 ms, reading a pixel at most 36 ms, writing at most 50 ms each). What did, twice, was **about 133 ms** right after the stored diagram came in: a script after `Response.json` that is most probably `documentBytes` (`diagram-document.ts`, called by `readPublicDocument`), which writes the whole document as JSON again. That was read from the code, not from a source map; since then the recorder names it as "writing JSON", so the next log settles it.
- Also seen: the share image is drawn whole at 2,732 by 4,096, found to be over 5 MiB, and drawn whole again at 1,932 by 2,896. No long task, but twice the work.
- A worker (step 5 of the Code section), measured in Chromium only, since CI installs no other browser: `createImageBitmap` of an SVG fails with `InvalidStateError`, there is no `Image`, texts have the widths of the page in both font stacks (difference 0), and 2,000 simple cards take 96 ms. Against the SVG 0 pixels differ at scale 1 and 0.5, and 50 of 676 at 0.1 (by up to 40 of 255). The card had no shadow, icon or cut text. Firefox and WebKit are not measured (verify before anyone builds on it). See D6.
- Differences from the Code section: the diagram has `budget.manyTablesCount` (2,000) tables, since `budget.tableCount` is 500. It is the text of `generateLargeDbml`, which the typing steps know. Typing goes on until the thumbnail is sent and then stops, because a share image that is no longer the newest is not sent. `openLargeText` moved from `presence-speed.spec.ts` to `live-speed-pages.ts`, and `code-typing-pages.ts` exports its recorder.
- For part 2: make this test strict and keep `picture-recorder.ts` for its causes. "Planning" and "writing" are told apart by the text measurer's canvas of 1 by 1 pixel and the first measured text, so keep those or change the recorder with them. `canvasPatterns` in `scripts/ci/changes.ts` has neither `features/thumbnails/` nor `features/sharing/`: without them a later pull request that changes only the pictures does not run this test.
- Checked by the adviser on both commits, the numbers and the causes read, nothing to change; the performance job of its head commit had not run yet
- Left: parts 2 to 4. CI on the head commit is still open but for the `performance` job. `bun run check` on the laptop stops at the WebAssembly modules, which are not built in this worktree; nothing else is wrong there.
- Decisions: D6.
- Files: `apps/web/tests/performance/` (`pictures-speed.spec.ts`, `picture-recorder.ts`, `code-typing-pages.ts`, `live-speed-pages.ts`, `presence-speed.spec.ts`).
- Open questions: none.
