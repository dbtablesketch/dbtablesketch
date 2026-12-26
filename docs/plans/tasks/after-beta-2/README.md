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
- [x] Part 3 Less thrown away while drawing (one condition not fully met: a usual page may still have one task over 35 ms that is all, or mostly, the browser's collection; see Handoff)
- [ ] Part 4 A group toolbar that stays

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/after-beta-2`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): a slow computer is made by the browser itself, with `Emulation.setCPUThrottlingRate`, so that a measurement does not depend on which runner a job gets. Reason: three runs in a row passed with 37 ms at most, and a slow runner then had 71 ms.
- D3 (2026-12-26, adviser): part 2 is split: the two tasks of script (A and B) and the collection of memory (C) are a part each. Reason: part 1 found three causes that each reach 50 ms alone.
- D4 (2026-12-26, part 2): the panels' lists stay in the task that takes the answer; only the canvas waits. Reason: with the index kept whole they are not made at all for a column's new name, and without the canvas's build that task is not over about 15 ms on a slowed page.
- D5 (2026-12-26, part 2): nothing finishes the waiting build early. Reason: only the canvas reads its nodes and lines; exports, thumbnails and undo read the core, the light index or the render cache, which are never late. Work that waits is dropped by a newer answer, a jump, a gesture's build or the end of the canvas.
- D6 (2026-12-26, part 3): a step's size follows the time its own work takes; its frame only halves it, when longer than 34 ms. Reason: on a slowed page every frame is long, so steps fell to one table each and the drawing took up to 186 of them.
- D7 (2026-12-26, part 3): after a jump come the tables in view (with the lines between them), then the other tables in batches of 150, then the lines to those, and with the last step the lines that do not reach the view. Reason: Svelte Flow makes its maps of all nodes, or of all lines, again for each new list, and goes through every line it has in each step.

## Handoff

- Done: part 3, in `6489c3d9` and `546ec4f1`; the commit with this Handoff takes the measuring out. No task of the typing is over 50 ms on the slowed pages in two jobs in a row (160716025543 and 160722503188).
- Not fully met: "usual pages none over 35 ms". One of three usual pages was over it in each job: 36.5 ms (22.9 of it collection), then 52.8 ms. The second is all V8's own: it ended a collection between two steps, in a task without any script, with 41.5 ms of marking left (about 10 of it waiting for its other threads). The page's long task observer does not report it, so CM-03.6 passed at its first try. The part file says to end with the numbers in this case; no limit was raised.
- Longest task of each page, both typings, in ms:

| Page | Part 2 | `6489c3d9` | `546ec4f1` |
|---|---|---|---|
| Usual 1, 2, 3 | 21.7, 28.5, 27.1 | 28.7, 31.6, 36.5 | 24.6, 52.8, 28.5 |
| Slowed 1, 2, 3 | 41.8, 50.4, 47.3 | 37.8, 38.5, 46.7 | 33.1, 35.1, 43.6 |

- After the first typing's jump:

| What | Part 2 | `546ec4f1` |
|---|---|---|
| Timer tasks of 1.5 ms or more (nearly all are steps), usual | 91 (page 1) | 54 to 60 |
| The same, slowed | 134 to 186 | 90 to 97 |
| Last step after the last letter, usual | 2.3 s (page 1) | 1.7 to 1.8 s |
| The same, slowed | 3.7 s to over 5 s | 2.6 to 2.8 s |
| Freed by the small collections, slowed | 120 to 142 MB | 82 to 95 MB |
| Full collection, slowed | 28.7 to 29.8 ms | 20.6 to 30.0 ms |
| Memory made by one typing (sampled) | 262 MB (part 1) | 204 MB |

  The jump itself begins about 0.45 s after the last letter. Hand-overs were not counted apart: the timer tasks stand for them.
- What changed: `showInBatches` in `canvas-view.svelte` (D7; what waits is kept in sets that only shrink; a list that did not change is not handed over) and `drawing-steps.ts` (`nextStepSize` by work, D6; `linesTouching`; `stopWaiting`), with unit tests. `areLinesWaiting` makes a build that comes in the middle of the steps (a selected table, an edit's answer) go on in steps, and `linesShownWithTables` in `drawing-steps.ts` keeps the lines that still waited waiting: such a build begins with the lines already on the page (by id, the plain ones too) and those of tables it adds, its steps bring the rest, and a removed line goes at once. The adviser's review found that `6489c3d9` to `7fdb9aec` did hand over all remaining lines at once there; the measured typing does not reach that case, the unit tests do. The path for more than 150 new tables in view still shows the lines of its tables with them, as before part 3.
- Look: the same at rest. During a jump the lines to tables out of view now come after all tables in view; no line comes without its tables.
- Not done: the frame of the second typing at about 450 ms (at most 29.4 to 40.1 ms now, 41.8 to 43.5 before), still the browser's own style, layout and paint, whose cause was not looked for.
- Other speeds, in job 160722503188: PF-01 at 100% and 35% no long task and nothing dropped; 2,000 tables at 15%: 0.5% dropped, 1.8% with a selection, 0.0% presenting; CV-25.4 at 15%: 16.7% dropped, 70 ms at most (22.9% and 81 in part 2). In the job before, presenting at 15% had one task of 64 ms; runs of other branches have up to 79, and the budget is 110. An edit is answered in 63 ms at most.
- The repair, `b22e5ed4`, performance job 160729468450: passed, every budget held, but on a much slower runner. The core's own answers, which the repair does not touch, took 932 ms for the first reading and 106 ms for the slowest edit (638 and 63 in job 160722503188), so 1.5 to 1.7 times as long. Its numbers:
  1. CM-03.6: one task of 50 ms in the first typing, just at the limit, none in the second; passed at the first try. The one slowed page: 48.7, 47.6, 46.9, 44.5 and 43.4 ms; two of the five are plain typing before any jump.
  2. PF-01, 2,000 tables at 15%: 12.1% dropped and 55 ms at most, 18.7% and 55 ms with a selection, 11.0% and 60 ms presenting. At 35%: 0.9%, 0.4% and 8.4%, no long task. CV-25.4 at 15%: 38.6% and 156 ms (runs before this task: 18.9 to 39.0%, 77 to 158 ms).
  3. These pans are worse than in the two jobs before. The slow runner explains it, but one job does not prove it: compare the `performance` job of the newest commit, and look at `areLinesWaiting` during a pan should they stay this high beside an edit of about 60 ms.
- `code-typing-speed.spec.ts` keeps one page slowed to half speed, which prints its five longest tasks ("Longest tasks of typing at half speed") and fails nothing. Unlike the observer it also counts tasks that are only collection.
- Checks: Prettier, ESLint on the changed folders, the typecheck and the canvas unit tests pass locally. `bun run check` passes. On `6489c3d9` every e2e shard and pixel comparison passed; `acceptance` was cancelled by the next push. On `546ec4f1` too, with `server e2e`. The repair after the review is `b22e5ed4`: its `performance` job passed, its e2e shards were still running when this was written. CI on the commit with these numbers is open.
- Sizes: all JavaScript is 829,769 of 830,000 bytes. Part 4 has 231 bytes; `totalGzipBytes` may go up to 832,000 when code taken out is not enough.
- WebAssembly modules: `wasm-bindgen` is not installed on the laptop; the modules CI built are in `apps/web/src/lib/core/wasm-modules/` (git ignores them), and `bunx --bun vite build` in `apps/web`, then `bun scripts/bundle-size.ts`, gives the sizes.
- Local files until the task ends, in `~/prefetch/dbtablesketch/after-beta-2/`: `artifact1/` to `artifact4/` (traces, profiles, source maps), `perf-<commit>.log`, and `scripts/`.
- No changelog line: code mode is itself still under Unreleased.
- Checked by the adviser on 2026-12-26: the diff and the repair `b22e5ed4` read; the numbers read in the logs of jobs 160716025543, 160722503188 and 160729468450.
- Left: part 4.
- Decisions: D6, D7.
- Files: `canvas-view.svelte`, `drawing-steps.ts`, `drawing-steps.test.ts`, `code-typing-speed.spec.ts`.
- Open questions: none.
