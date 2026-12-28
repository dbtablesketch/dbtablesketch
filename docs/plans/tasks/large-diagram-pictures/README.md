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
- [x] Part 2 Drawn in steps
- [x] Part 3 The same picture, of the right revision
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
- D12 (2026-12-29, part 3): the thumbnail goes on being read from the open document, and takes the server's revision right after it was read. When the document has a change that the server has not confirmed, nothing is drawn, and the save of that change draws at once, without the 60 seconds between two thumbnails. Reason: reading the stored document, as the share image does, would add a download and a second core to each thumbnail, and nothing may add work to a drawing.
- D13 (2026-12-29, part 3): the 60 seconds count one picture from its first reading until its file is written, a share image that is drawn twice as one, and not the upload. Reason: that is what holds the next picture and leaving the editor up.

## Handoff

- Done: parts 1 to 3. Part 3's commit has not run in CI: its first check runs are those of the commit of this handover. The local checks (`bun run check`) passed.
- The revision (PF-04.3, D12): `renderDiagramThumbnail` waits for a whole save that is on its way, reads the diagram and asks `savedRevision` in the same moment. That is `LiveSaving.documentRevision` while live (null while a change waits), else the revision of the last whole save (`DiagramStorageController.isDocumentSaved`). The uploader sends the revision it is given back, and skips a waiting one that the last thumbnail already shows. The share image had its revision right already.
- The limit (PF-04.4, D13): `canvas-ui/image-export/drawing-limit.ts` (`drawWithinLimit`), used by the uploader and the sender. After 60 seconds the drawing fails, its next `pause` fails too, the file's worker and the share image's own core end, and a late answer is dropped. `flush` waits no longer than that.
- How long a share image takes: not measured on its own yet. In the log of `f3fd1582` the second public round took 87 s, of which over 65 s are the work and the wait before it, so one drawing of about 300 layers takes under 20 s, and a first one that is drawn twice should take under 40 s of the 60. `pictures-speed.spec.ts` now logs "The share image was sent N s after the work": read it, and draw less if it comes near 60.
- Tests that have not run yet:
  - Vitest: `thumbnail-uploader.test.ts` (changed, three new), `diagram-thumbnail-image.test.ts` (new), `share-image-sender.test.ts` (one new), `live-saving.svelte.test.ts` (one line more).
  - Server e2e: `pictures-look.spec.ts` (PF-04.2) and `pictures-of-a-revision.spec.ts` (PF-04.3, PF-04.4), with their steps in `picture-steps.ts`. The look is compared with the exported SVG drawn at once, as before this task. If only a few pixels of the thumbnail differ, look at the attached difference first: layers round colors a little, and WebP changes them again.
- Checks of `7b94b175`: every job passed but `server e2e` (and `passed`, which follows it). There TM-08.9 (`single-sign-on-account.spec.ts`, an account without a password is deleted) failed twice: once on the contrast of a button that was still fading, once on the address after it. Its code is not of this branch and it passed on `f3fd1582`, so it was taken for a flake and not changed; the push of part 3 runs it again. DC-01.4 with 2,000 tables passed on its second try. PF-04.1 had no task over 50 ms, private or public, at the first attempt.
- For part 4: begin with the check runs of this commit. `diagram-editor.svelte` got `savedRevision` and what it hands to the thumbnail, nothing else. Develop has moved on by documents only (`c674e491`).
- Checked by the adviser on Taken from the files by the adviser: Status, Handoff and the commit; the diff is read while part 4 runs, and what is found goes into its tab. The new tests had not run yet
- Left: part 4.
- Decisions: D7 to D13.
- Files: `apps/web/src/lib/features/canvas-ui/image-export/` (`drawing-limit.ts`, `rasterize-image.ts`), `features/thumbnails/`, `features/sharing/share-image*.ts`, `features/live/live-saving.svelte.ts`, `features/diagrams/diagram-storage-controller.svelte.ts`, `features/shell/diagram-editor.svelte`, `apps/web/tests/server/picture*.ts`, `apps/web/tests/performance/pictures-speed.spec.ts`.
- Open questions: none.
