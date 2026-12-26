# after-beta-2 Repairs after the second beta (#1079)

Two faults CI found around the second beta: typing in the code of a very large diagram pauses for more than 50 ms on a slow computer (#1079), and the group toolbar moves just as Delete group is clicked (#1087).

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue after-beta-2 part N from docs/plans/archive/after-beta-2/README.md.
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
- [x] Part 4 A group toolbar that stays (the app always placed it once; the tests now bring it into view first, see D8)

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/after-beta-2`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): a slow computer is made by the browser itself, with `Emulation.setCPUThrottlingRate`, so that a measurement does not depend on which runner a job gets. Reason: three runs in a row passed with 37 ms at most, and a slow runner then had 71 ms.
- D3 (2026-12-26, adviser): part 2 is split: the two tasks of script (A and B) and the collection of memory (C) are a part each. Reason: part 1 found three causes that each reach 50 ms alone.
- D4 (2026-12-26, part 2): the panels' lists stay in the task that takes the answer; only the canvas waits. Reason: with the index kept whole they are not made at all for a column's new name, and without the canvas's build that task is not over about 15 ms on a slowed page.
- D5 (2026-12-26, part 2): nothing finishes the waiting build early. Reason: only the canvas reads its nodes and lines; exports, thumbnails and undo read the core, the light index or the render cache, which are never late. Work that waits is dropped by a newer answer, a jump, a gesture's build or the end of the canvas.
- D6 (2026-12-26, part 3): a step's size follows the time its own work takes; its frame only halves it, when longer than 34 ms. Reason: on a slowed page every frame is long, so steps fell to one table each and the drawing took up to 186 of them.
- D7 (2026-12-26, part 3): after a jump come the tables in view (with the lines between them), then the other tables in batches of 150, then the lines to those, and with the last step the lines that do not reach the view. Reason: Svelte Flow makes its maps of all nodes, or of all lines, again for each new list, and goes through every line it has in each step.
- D8 (2026-12-26, part 4): the app is not changed for #1087; the tests pan the group's controls into view before they click them. Reason: the toolbar is placed once. What moved was the whole canvas, scrolled by Playwright to reach a button out of view and put back by Svelte Flow (see Handoff). This plan changes nothing the app does.


## Handoff

- Done: part 4. The cause of #1087 is found and the tests that met it are mended (`7bffaedf`: every e2e shard and pixel comparison passed, the groups' unchanged). CI on the commit with this Handoff was open when it was written; the pull request is marked ready only once all its checks have passed.
- Cause, from the kept trace of job 160420572250: the styles that place the toolbar and the view are the same in every snapshot. `scrollLeft` of `.svelte-flow__wrapper` was 428, then 379, then 428 px between the tries, which is the 49 px. In this test the Sales group reaches past the canvas's right edge, so its toggle and toolbar are out of view. Playwright scrolls the wrapper (`overflow: hidden`, which scripts can still scroll) to reach them, and Svelte Flow undoes every scroll of it (`wrapperOnScroll` in its `Wrapper.svelte`). A click between the two reaches the empty canvas.
- A person with a mouse does not meet it: the toolbar cannot be clicked while it is out of view, and in view nothing scrolls.
- What changed, tests only: `panGroupControlsIntoView` (pans with the wheel, as a trackpad does) before the three clicks on the toggle in `canvas-behavior.spec.ts` (GR-05.1, GR-09.1, GR-09.2), and `selectGroup` moved to the helpers. The new `canvas-group-toolbar.spec.ts` reads the toolbar's place in each frame for a second on both pages, finds one place, then presses Delete group with a plain mouse click. It holds for the app as it was, so it guards the place and does not reproduce the old failure. `design-parity.spec.ts` clicks the same toggle without the pan; #1087 names no failure of it and it is left as it is.
- Speed first, as asked: the repair of part 3 is not slow. Job 160735853276 (same app code as `b22e5ed4`), 2,000 tables at 15%: 2.7% dropped, 3.1% with a selection, 1.3% presenting, 33 ms at most and no long task, against 12.1%, 18.7% and 11.0% on the slow runner of `b22e5ed4`. The core's first reading took 652 ms and its slowest edit 66 ms (932 and 106 there). The slowed page's longest tasks: 42.6, 41.2, 35.7, 32.2 and 32.1 ms. CM-03.6 passed at its first try.
- `acceptance` failed on `7bffaedf`, where it ran to its end (the 12 runs before it were cancelled by the next push): DB-09.6 "has no passing test". `scripts/acceptance.ts` did not know the `%s` of a `test.each` title, so its Vitest test never matched; the Rust test covers it, but a pull request without Rust changes does not run that, and DB-09 is Accepted only since 2026-12-26. `%s` and its like now stand for any text, with a unit test; checked against the reports of the failed run.
- Left: nothing in this plan. For the adviser: a control out of view that gets the focus from the keyboard should stay out of view on the real canvas, since Svelte Flow undoes the browser's scroll, while the preview is a real scroll container. Read from the code, not tried. Following the focus would change what the app does, so it is not done here.
- Still open from part 3: one of three usual pages may have a task over 35 ms that is mostly the browser's own collection. The numbers of parts 1 to 3 are in `git show 6de62bd7:docs/plans/archive/after-beta-2/README.md`.
- Sizes: no app code changed in part 4, so all JavaScript stays at 829,769 of 830,000 bytes.
- No changelog line: nothing a user sees changed in part 4.
- Decisions: D8.
- Files: `canvas-behavior-pages.ts`, `canvas-behavior.spec.ts`, `canvas-group-toolbar.spec.ts`, `scripts/acceptance.ts`, `scripts/acceptance.test.ts`.
- Open questions: none.
