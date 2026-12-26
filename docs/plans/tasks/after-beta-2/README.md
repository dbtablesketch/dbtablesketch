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
- [x] Part 2 A shorter pause
- [ ] Part 3 Less thrown away while drawing
- [ ] Part 4 A group toolbar that stays

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/after-beta-2`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): a slow computer is made by the browser itself, with `Emulation.setCPUThrottlingRate`, so that a measurement does not depend on which runner a job gets. Reason: three runs in a row passed with 37 ms at most, and a slow runner then had 71 ms.
- D3 (2026-12-26, adviser): part 2 is split: the two tasks of script (A and B) and the collection of memory (C) are a part each. Reason: part 1 found three causes that each reach 50 ms alone.
- D4 (2026-12-26, part 2): the panels' lists stay in the task that takes the answer; only the canvas waits. Reason: with the index kept whole they are not made at all for a column's new name, and without the canvas's build that task is not over about 15 ms on a slowed page.
- D5 (2026-12-26, part 2): nothing finishes the waiting build early. Reason: only the canvas reads its nodes and lines; exports, thumbnails and undo read the core, the light index or the render cache, which are never late. Work that waits is dropped by a newer answer, a jump, a gesture's build or the end of the canvas.

## Handoff

- Part 3 under way. `6489c3d9` (tables in view, the others in large batches, then the lines alone) measured in performance job 160716025543: slowed pages 37.8, 38.5 and 46.7 ms at most, usual ones 28.7, 31.6 and 36.5; steps after the jump 101 to 108 slowed (134 to 186 before) and 59 to 66 usual (about 90). The commit after it hands over the lines that do not reach the view last; all JavaScript is 829,682 bytes, not measured yet. What follows is part 2's handover.
- Done: part 2, in `9232d487`. Tasks A and B are under 40 ms in both typings of all three slowed pages (performance job 160706943420, passed).
- What changed:
  1. `DiagramIndex.applyChange` keeps an entry, and the whole map, when a change says nothing new of it. A column's new name then makes no minimap, issues or Tables list again. The Tables list search follows `session.revision` too, since a column's name no longer changes the index.
  2. `canvas-view.svelte`: above `mostTablesOfSmallView` tables an answer of the core is built in a task of its own and handed to Svelte Flow in the next (`state/waiting-work.ts`, `canBuildWait`). A changed setting, or a gesture that holds a table, still draws at once. Item 4 of the Code section (tables, then lines) was not needed.
  3. `RenderCache.replace` compares field by field with `state/is-same.ts`, moved there from the docs, without making JSON text. Its test changes every field of every kind of render data.
- Measured on slowed pages 1, 2 and 3, in ms, from the traces:

| Task | Part 1, slowed, first typing | Now, first typing | Part 1, second typing | Now, second typing |
|---|---|---|---|---|
| A. The edit's answer (about 300 ms after `_long`) | 46.8, 46.2, 60.1 | none over 15 | 51.6, 40.1, 49.6 | none over 15.2 |
| B. The jump's answer (about 420 to 560 ms) | 48.2, 52.3, 43.1 | at most 20.3, 19.7, 20.4 | 29.5, 30.2, 30.1 | 26.5, 26.0, 30.3 |

  The drawing steps right after B (560 to 720 ms) take 28.5 ms at most.
- Still over 40 ms on the slowed pages, neither A nor B:
  1. C, the full collection during the drawing steps (about 2,300 to 2,450 ms, first typing): 40.4, 50.4 and 47.3 ms, of it 30.6, 32.7 and 31.5 ms collection. Slowed page 2 still breaks the limit with it. This is part 3.
  2. One frame of the second typing at about 452 ms: 41.8, 43.5 and 43.0 ms (part 1: 40.8, 40.6, 40.4). It is all the browser's own style, layout and paint (no script, no collection), after the table is selected; the profile's only app function in it is `scrollToTable` of the Tables list, 0.5 ms. Nothing was done about it.
- With the CPU profile, which makes tasks longer: 50.7 ms once in the second typing (23.2 ms collection), and 44.5 ms in the code editor's own drawing when the cursor moves.
- Usual pages: no task over 50 ms; the longest are 28.5 ms (18.7 ms collection) and 27.1 ms (all collection), 30.7 ms in part 1.
- Other speeds in the same job, all within budget. PF-01 at 100% and 35%: no long task. Two numbers are worse than in part 1's single run but inside the spread of nine recent runs: CV-25.4 at 15% dropped 22.9% with 81 ms at most (runs: 18.9 to 39.0%, 77 to 158 ms), and presenting 2,000 tables at 15% dropped 2.3% with one frame of 67 ms (runs: 0 to 10.1%, 17 to 67 ms).
- CM-03.6's 250 ms: the slowest edit was answered in 67 ms (71 in part 1). That test times the core's answer, not the drawing; the two tasks added after it are each under 31 ms on a slowed page.
- For part 3, from part 1's heap profile (one typing, 262 MB made, sampled): Svelte Flow 85, the code editor's parser 52, `relationship-line.svelte` 23, `relationship-edge.svelte` 16, `showPart` and `drawStep` 13, `flow-elements.ts` 12, the core's answers 8, `render-cache.svelte.ts` 5. Each drawing step hands Svelte Flow new lists, and `adoptUserNodes`, `updateConnectionLookup` and `getLayoutedEdges` then make their maps again for everything drawn; that link is read from the code, not measured apart. The collection starts wherever the page happens to be. The last entry was measured before part 2 took the JSON text out.
- Local files until the task ends, in `~/prefetch/dbtablesketch/after-beta-2/`: `artifact1/` (part 1) and `artifact2/` (part 2) with traces, profiles and source maps; `scripts/analyze.ts <artifact folder> <trace> trace <ms>` names the functions of long tasks; `perf-9232d487.log` is the job's log.
- WebAssembly modules: `wasm-bindgen` is not installed on the laptop, so `build:wasm` fails. The modules CI built on `5769b7d5` (the same Rust code) are in `apps/web/src/lib/core/wasm-modules/`, which git ignores; the typecheck and the tests run with them.
- Checks: Prettier, ESLint on the changed folders and the typecheck pass locally, and the unit tests too (CM-06.3 failed once with everything running at the same time and passed alone). On `9232d487` every check had passed except: acceptance. CI on the commit with this Handoff is open.
- Sizes: all JavaScript is 829,390 of 830,000 bytes (829,173 before). Part 3 has 610 bytes; the Known facts of part 2 allow `totalGzipBytes` up to 832,000 when code taken out is not enough.
- The temporary measuring test in `code-typing-speed.spec.ts` stays until part 3 is done. No limit was raised, no try added.
- No changelog line: code mode is itself still under Unreleased.
- Checked by the adviser on 2026-12-26: the diff read; the tasks of all pages read in the log of job 160706943420. A and B are under 31 ms, C is as before (40.4, 50.4 and 47.3 ms).
- Left: part 3, then part 4.
- Decisions: D4, D5.
- Files: `canvas-view.svelte`, `diagram-editor.svelte`, `keep-unchanged-docs.ts`, and in `state/`: `diagram-index.svelte.ts`, `render-cache.svelte.ts`, `table-search.svelte.ts`, `is-same.ts`, `waiting-work.ts`, with their tests.
- Open questions: none.
