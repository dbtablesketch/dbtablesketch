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
- [ ] Part 1 What stops the page
- [ ] Part 2 Drawn in steps
- [ ] Part 3 The same picture, of the right revision
- [ ] Part 4 Controls the keyboard reaches, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/large-diagram-pictures`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the thumbnail is drawn as the share image is, in layers with a pause before each, unless part 1 finds that a worker can draw the same with its fonts in each browser and is clearly better. Reason: the code is there and tested (`diagramSvgLayers`, `rasterizeSvgLayers`), and an SVG becomes pixels through an `Image`, which a worker does not have.
- D3 (2026-12-28, adviser): this task runs beside `discussion-badges`, though the building order lets lane B finish that first. Reason: the two share no file but `canvas-view.svelte` and `diagram-editor.svelte`, and the next beta gains from it.
- D4 (2026-12-28, adviser): leaving the editor waits for no idle moment: from `flush` on the pauses are only the next task. Reason: the person waits then, and nobody types.
- D5 (2026-12-28, adviser): #1097 is tried first, on both pages. If the real canvas does bring the control into view, the test stays and nothing else changes. Reason: the issue was read from the code.

## Handoff

- Done: part 1 is under way: `pictures-speed.spec.ts` with `picture-recorder.ts`, and a temporary `worker-drawing-probe.spec.ts`, both waiting for their first `performance` job.
- Left: the numbers of part 1, removing the probe, then parts 2 to 4.
- Decisions: D1 to D5.
- Files: `apps/web/tests/performance/` (`pictures-speed.spec.ts`, `picture-recorder.ts`, `code-typing-pages.ts`, `live-speed-pages.ts`).
- Open questions: none.
