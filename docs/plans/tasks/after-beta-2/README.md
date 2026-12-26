# after-beta-2 Repairs after the second beta (#1079)

Two faults CI found around the second beta: typing in the code of a very large diagram pauses for more than 50 ms on a slow computer (#1079), and the group toolbar moves just as Delete group is clicked (#1087).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue after-beta-2 part N from docs/plans/tasks/after-beta-2/README.md.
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
| Worktree | `worktrees/after-beta-2` | 2026-12-26 |
| Branch | `feat/after-beta-2` from `origin/develop` at `0cbc784c`; each part pulls it first | 2026-12-26 |
| Commits | `<type>:[#1079] summary` | 2026-12-26 |
| Pull request | #1095 (draft; part 4 marks it ready) | 2026-12-26 |
| CI | every part | 2026-12-26 |
| Issues | #1079 (typing), #1087 (the group toolbar); part sub-issues #1092 to #1094 and #1096 (label `part`) | 2026-12-26 |
| Criteria | CM-03.6 and GR-05.1 kept (tests name them; the adviser ticks them at the fold) | 2026-12-26 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/after-beta-2`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1079] merge develop into feat/after-beta-2"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/after-beta-2/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing here changes what the app does or looks like: the design preview and the real canvas stay the same, pixel for pixel.
- No speed limit is raised, no try is added and no test is skipped: only the owner changes a limit.
- All JavaScript is at 829,173 of 830,000 bytes: write the size in Handoff, and take code out before raising `totalGzipBytes`.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. Parts 1 to 3 measure, so they do wait for the `performance` job of their pushes. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-a-slow-computer.md` | opus | #1092 | What fills the pause, named from traces (#1079) |
| 2 | `part-02-a-shorter-pause.md` | opus | #1093 | An edit and a jump stay under 40 ms a task on a slowed computer (#1079) |
| 3 | `part-03-less-thrown-away.md` | opus | #1096 | CM-03.6 holds on a slowed computer too (#1079) |
| 4 | `part-04-a-toolbar-that-stays.md` | opus | #1094 | Delete group is hit every time, and the pull request ready (#1087) |

## Status

- [x] Plan drafted 2026-12-26.
- [x] Part 1 Typing measured on a slow computer
- [ ] Part 2 A shorter pause
- [ ] Part 3 Less thrown away while drawing
- [ ] Part 4 A group toolbar that stays

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/after-beta-2`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): a slow computer is made by the browser itself, with `Emulation.setCPUThrottlingRate`, so that a measurement does not depend on which runner a job gets. Reason: three runs in a row passed with 37 ms at most, and a slow runner then had 71 ms.
- D3 (2026-12-26, adviser): part 2 is split: the two tasks of script (A and B) and the collection of memory (C) are a part each. Reason: part 1 found three causes that each reach 50 ms alone.

## Handoff

- In progress (part 2, 2026-12-26): items 1, 2 and 3 of the Code section are built and pushed; the `performance` job of that commit decides whether item 4 is needed. Part 1's Handoff below stands until then.
- Done: part 1. `code-typing-speed.spec.ts` has a second, temporary test, "what fills the longest tasks of typing (#1079)", which fails nothing. It opens three usual pages, three at a throttling rate of 2, one more with a CPU profile and one with a heap profile. The app's own files are as they were.
- Measured on `5769b7d5` (performance job 160697660490, passed). Longest task of each page, first and second typing: usual 21.1 and 20.4, 22.4 and 25.9, 26.2 and 30.7 ms; slowed 52.9 and 51.6, 52.3 and 40.6, 60.1 and 49.6 ms. All three slowed pages break the limit, always after `_long`.
- Three different tasks reach 50 ms on the slowed page, each on its own, so all three have to shrink:

| Task (time after `_long`) | Length on the slowed pages | What fills it | Ours |
|---|---|---|---|
| A. The edit's answer reaches the page (about 300 ms) | 46.8, 46.2, 60.1; second typing 51.6, 40.1, 49.6 | Script in one Svelte flush, 39 to 56 ms; collections at most 4.7 ms | Nearly all |
| B. The answer for the jump's new rectangle (about 460 ms) | 48.2, 52.3, 43.1; once more at 1,039 ms with 41.3 | Script: taking the answer 6 to 7, `RenderCache.replace` about 10, one flush 28 to 35 | Mostly; about half of the flush is Svelte Flow's edges |
| C. A full collection of memory during the drawing steps (about 2,000 to 2,300 ms) | 52.9, 42.7, 41.5 | One collection of 32.7, 31.5 and 28.9 ms, then the frame's or the step's own work | The collection is the browser's; part of what it collects is ours |

- Inside A, from the CPU profile (one page, task of 51.5 ms; it makes tasks longer, so read it as shares):
  1. The effect at `canvas-view.svelte:510`, 19.5 ms: `buildFlowElements` 15.1 (of it `relationshipEdgeFor` 7.2) and `showInBatches` 4.2.
  2. The `issues` list of `diagram-editor.svelte:1123`, 6.7 ms, and `issueOffsets` in `issues-panel.svelte:36`, 2.4 ms: made again for every issue at each edit.
  3. The minimap's lists in `diagram-canvas.svelte` (lines 75 to 140), about 5 ms: made again for all 2,000 tables.
  4. The rest is Svelte's own checking of what changed.
- Inside B, from the same profile (61.8 ms): taking the message in `worker-transport.ts:33` 10.9; `RenderCache.replace` 10.3 (`isSameRenderData` 5.1, by comparing JSON text); the effect at `canvas-view.svelte:510` 14.8; Svelte Flow's list of visible edges 15.0 (`updateConnectionLookup` 5.1).
- About C: the collection starts wherever the page happens to be, on two of three pages inside the callbacks of `after-frame.ts` (lines 11 and 12), as in the failure of `c79c40bb`. So its 61 ms there were most likely this collection; that run has no trace, so this is not proven. On the usual pages a full collection took 13 to 21 ms. Small collections reach 18.0 ms slowed and 21.4 ms usual.
- What is thrown away, from the heap profile (one typing, 262 MB made, sampled, counted to the nearest app or library frame): Svelte Flow 85, the code editor's parser 52, `relationship-line.svelte` 23, `relationship-edge.svelte` 16, `showPart` and `drawStep` themselves 13, `flow-elements.ts` 12, the core's answers 8, `render-cache.svelte.ts` 5. Small collections freed 126 to 169 MB in a slowed page's first typing. `showPart`'s own copies are small, but each step hands Svelte Flow new lists, and `adoptUserNodes`, `updateConnectionLookup` and `getLayoutedEdges` then make their maps again for everything drawn. That link is read from the code, not measured apart.
- Checked by the adviser on 2026-12-26: the numbers of all six pages read in the log of job 160697660490; they are as the Handoff says.
- Left: parts 2 and 3.
- For part 2, in the order of the numbers: (1) split A and B, so that taking the answer, the panels' lists and the canvas's build each get a task of their own, and make the issues' and the minimap's lists only when what they show changed; (2) fewer new lists for Svelte Flow in the drawing steps, for C. A and B alone do not bring C under 50 ms with a margin. The slowed pages stay as a printed number; the tracing, the profiles and `round`/`step` marks go.
- One task of 75.8 ms (22 ms of it a collection, the rest not script) came only on the page with the CPU profile, in its second typing; the pages without a profile had none like it.
- Local copies until the task ends (the artifact lives one day): traces, profiles and source maps in `~/prefetch/dbtablesketch/after-beta-2/artifact1/`, and `scripts/analyze.ts <artifact folder> <trace> trace <ms>`, which names the functions of long tasks, beside it.
- Checks: Prettier and ESLint pass locally; the app's typecheck has four errors here only because this worktree has no built WebAssembly modules. On `5769b7d5` every check had passed except `acceptance`, still running when this was written. CI on the commit with this Handoff is open.
- Sizes: no app code changed, so all JavaScript is still 829,173 of 830,000 bytes. Part 2 must take code out for what it adds.
- Decisions: D1 to D2.
- Files: `apps/web/tests/performance/code-typing-speed.spec.ts`.
- Open questions: none.
