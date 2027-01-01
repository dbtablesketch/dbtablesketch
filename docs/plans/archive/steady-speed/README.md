# steady-speed Speed tests that fail only for a reason (#1485)

On 2026-12-31 three of 15 `performance` jobs failed, each on another test and on commits that had nothing to do with it: PF-01.5 while presenting (54 ms of 50), PR-03.7 (96 ms) and AI-03.4 (156 ms). The processor alone does not explain it. Every pull request and every merge meets this job, so each miss costs a run of all of CI. This task finds what the misses are made of, makes the app do less there, and changes no limit.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue steady-speed part N from docs/plans/archive/steady-speed/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What         | Value                                                                                                                              | Checked    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Worktree     | `worktrees/steady-speed`                                                                                                           | 2027-01-01 |
| Branch       | `feat/steady-speed` from `origin/develop` at `5ef705f8`; each part pulls it first                                                  | 2027-01-01 |
| Commits      | `<type>:[#1485] summary`                                                                                                           | 2027-01-01 |
| Pull request | #1503 (draft; part 4 marks it ready)                                                                                               | 2027-01-01 |
| CI           | every part                                                                                                                         | 2027-01-01 |
| Issues       | feature issue #1485; part sub-issues #1499 to #1502 (label `part`)                                                                 | 2027-01-01 |
| Criteria     | AI-03.4, PR-03.7, PF-01.5 (ticked already; they stay so, and hold with room) (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/steady-speed`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1485] merge develop into feat/steady-speed"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/steady-speed/`.
- Local lint and light tests are allowed again (owner, 2027-01-01, until they say stop): before a push a part may run `eslint`, `svelte-check`, `prettier` and the `vitest` or `bun test` files that its change touches, one at a time. Still only in CI: Playwright, whole builds, the whole test suites and heavy cargo runs, since the laptop has 8 GB and another session runs beside this one. This goes before the rule above and before every line of the part files that says to run no check on the laptop. Every check in CI still has to pass before `gh pr ready`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The limits in `performance-budgets.json`, the number of attempts, the size of what is measured and the criteria stay as they are; they are the owner's. A test is never made to pass by measuring less.
- Say in Handoff what was measured and what is only thought. One run proves nothing here: a claim names how many runs it stands on, and on which processors.
- What people see stays the same: the look of an answer, of a review and of the canvas, and the design preview (CV-19). The pixel comparisons and `assistant-long-answers.spec.ts` hold it.
- Traces and logs: `gh api --allow-escape-sequences repos/shibbirweb/dbtablesketch/actions/jobs/<id>/logs > file`; the artifact `performance-results` is kept for a day. The adviser's saved logs are `~/prefetch/dbtablesketch/adviser/perf-*.txt`: with a miss `perf-1431-3.txt`, `perf-1490.txt`, `perf-1493.txt`, `perf-1498.txt`, passed `perf-ok-*.txt`.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File                              | Model | Issue | Output                                                                                                                             |
| ---- | --------------------------------- | ----- | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `part-01-name-the-cause.md`       | opus  | #1499 | Each counted attempt logs its garbage collections and the machine's speed; a temporary job samples the three tests on many runners |
| 2    | `part-02-a-long-answer.md`        | opus  | #1500 | AI-03.4's text of 128,000 tokens without a long collection                                                                         |
| 3    | `part-03-a-followed-review.md`    | opus  | #1501 | PR-03.7 with room, by reading and copying less of a large diagram                                                                  |
| 4    | `part-04-presenting-and-ready.md` | opus  | #1502 | PF-01.5 while presenting, the sampling job gone, the pull request ready                                                            |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 A miss names its cause (2027-01-01; CI on its last commit is still open)
- [x] Part 2 A long answer keeps less (2027-01-01; the test passed in 72 of 72 repeats, its room is small, see Handoff)
- [x] Part 3 A review that follows does less (2027-01-01; no task over 50 ms in 48 of 48 repeats, CI on its last code commit is still open)
- [x] Part 4 Presenting, and ready (2027-01-01; PF-01.5 failed in none of 40 repeats but got no more room, D9; every check on `4aa95070` passed, the pull request is ready)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/steady-speed`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the sampling job of part 1 is temporary: it is on this branch only and part 4 takes it out before `gh pr ready`. Reason: about one `performance` job in five failed, so a cure can only be seen in many runs, and the required checks must not change.
- D3 (2027-01-01, adviser): no line in the changelog unless people can notice a change. Reason: the changelog is written for users.
- D4 (2027-01-01, part 1): the sampling job is a workflow of its own, `.github/workflows/speed-samples.yml`, and not a job in `ci.yml`. Reason: `scripts/ci/workflow-gates.test.ts` (DR-02.3) lets no job of `ci.yml` stay out of the `passed` gate. It runs on a push to this branch that changes more than `docs/`, and a miss does not turn it red. Part 4 deletes the file and sets the count of Chromium jobs in that test back to 6.
- D5 (2027-01-01, part 2): the text of an answer is drawn by a script (`answer-section-drawing.ts`) and not by components, with one listener for all of its buttons; `message-text.svelte` stays for the discussions and for what the person wrote. Reason: a component for each word in code, item and block keeps effects and closures for thousands of elements for good, and each is work for the frame that draws it. A unit test compares the two after every piece of a growing text, so they cannot drift apart.
- D6 (2027-01-01, part 3): a newer review is drawn on the canvas of the one before, in place of a new canvas for each, as the shared view does (`showReopenedDocument`). Reason: in CI's trace of a review that follows (`ec1809c4`, one run) making the canvas again were the tasks of 26 to 32 ms of each review, with 23 ms of styling after it, and its old elements are what the collector has to mark. What a person sees of it: what they selected in the review stays selected. No line in the changelog: the review of changes is under its Unreleased still, and its lines stay right.
- D7 (2027-01-01, part 3): step 1 of part 3's Code, looking less often than once a second, is not taken. Reason: the trace names the work of each review, which the other steps take out, and the person would wait longer for what others change.
- D8 (2027-01-01, part 3): while a review or compare mode covers the editor, its Issues list, Tables list, command palette and minimap keep what they had and are worked out once when it is uncovered (`heldWhile`). Reason: in the trace each change of somebody else cost a task of 5 to 8 ms and some 3 MB there, ten a second, for an editor that is invisible and inert then; that had become more garbage than the review itself. The index, the render cache and all that an action reads stay current.
- D9 (2027-01-01, part 4): tables and lines are not put on the page ahead of a moving view. Reason: step 1's remedy, fewer of them in one frame, was built and measured against the app before it on the same runners: 2 of 40 repeats of PF-01.5 failed with it and none without, and its longest task was 53 ms in place of 42 in eight profiled runs; in half of the profiled runs of the app before, the longest task brought in next to no tables. The commits `83ca6566` to `651b5027` have it.

## Handoff

- Done: part 4, and with it the plan. All 68 check runs on `4aa95070` passed, `performance` at its second run (RT-09.11, below), and #1503 is ready. This text and the tick are not committed, for the fold. PF-01.5 while presenting was sampled and nothing in the app changed for it (D9): presenting 500 tables at 35% had a task over 50 ms in 2 of 42 attempts and failed in none of 40 repeats (Samples of part 4). The sampling job is gone (`speed-samples.yml`, and the count in `workflow-gates.test.ts` is back).
- Drawing, erasing and moving a drawing near an edge of the view scroll it while presenting, as in the preview, and following somebody does not end by it (`trackDrawing` in `canvas-view.svelte`, `presentation-edge-scroll.spec.ts` on both pages, a step in `follow-presenting.spec.ts`). They passed on `4b79dcf8`. CV-01.4's text does not name drawings; the test bears its number.
- RT-08.7 has another cause and was left: the leader's zoom changes a little with each step, each change styles the whole canvas again, and style and layout with no script are most of its long frames, often with some 10 ms of marking. The app without any change of this part failed in 7 of 32 repeats in one run (18 of 43 attempts over 50 ms, 73 at worst) and in 5 of 40 in another. So it turns the `performance` job red now and then; it asks for a task of its own.
- RT-09.11 missed twice in 13 runs of this branch: 1.80 on `4aa95070` (EPYC 9V45, 0.78 ms and 1.40 ms a frame) and 1.65 in the whole suite; 1.5 is allowed, from one measurement of 2.5 seconds each. Nothing here can reach it, by reading the code: the page that is measured only watches, so `trackDrawing` never runs there, and no file that draws strokes or takes live messages is changed. Not proven: 15 runs of other branches had no miss, 1.19 on average and 1.38 at most, and the 13 here 1.31 on average, on different machines. At a quarter of the speed, where a real cost would show more, both are alike, 1.03 and 1.05. If it misses again, compare the two apps on the same runners.
- Mended: the first test of `change-review-follows.spec.ts` (the new table stood 10 pixels right of the review's view, so it was rightly not drawn; the test fits the view now).
- The assistant's panel was 45,060 bytes of 45,000 once CI built this branch with develop's own AI keys (44,937 there alone). The words that only an answer's cards have are loaded with the cards now (`answer-card-messages.ts`), 326 bytes less for that file, 44,717 on CI, and `answer-section.svelte` is part of `answer-text.svelte`; the budget is as it was.
- Missed once and passed at the retry or not touched here, and not among the known flakes: CM-11.2 (`code-mode-files.spec.ts`, the code too large for a link, real) and EX-13.6 (`read-diagram-from-image.test.ts`, 1,059 ms of 1,000 by the clock).
- `follow-speed.spec.ts` names the collections of its long tasks, as the other three do.
- Decisions: D9. Open for the adviser: a task for RT-08.7, and whether CV-01.4 is to name the drawings of a presentation.

- Done: part 3. With a review open while somebody else makes ten changes a second, no attempt of 48 had a task over 50 ms; the app before had them in 13 of 57 attempts and failed 4 of 48 repeats, on the same runners in the same run (Samples of part 3). No limit, number of attempts or size of a measurement changed.
- How, in the order it was made: the review's session opens the file the core wrote while nothing is removed (`drawnFile`), the answer is parsed once, `putBackRemoved` copies only what it changes, and the canvas stays (D6, `caf92cac`); `DiagramIndex.load` keeps the entries that say the same (`aba4f39a`); the lists of the covered editor wait (D8, `9364b79c`). The first two alone did not show in the misses.
- Checked by the adviser on the commits, the samples of its three runs and that no limit changed; CI on `9364b79c` was still running with no failure.
- Left: part 4. CI on `9364b79c` was still running when this was written, with nothing failed; the commit with this text changes only the docs and is only local, so that the run goes on. Part 4 reads that run first. Not run by anything yet then: the end of the first test in `change-review-follows.spec.ts` (the editor's lists after the review is closed). On `caf92cac` no check had failed when the next push came, the server tests among them.
- For part 4: `speed-samples.yml` measures PR-03.7 alone now, 6 times with each of two apps (`before` is `20c299ef`). For PF-01.5 change the `-g` and APP_BEFORE. `heldWhile` and the kept index entries touch the editor's canvas too, so PF-01.5 may have changed with them; nothing here measured it.
- New tests: `change-review-follows.spec.ts` (the last of several changes is in the review that stays, its canvas and selection go on, a mark goes), `change-marks.test.ts`, `held-while.svelte.test.ts`, and some in `both-sides`, `reviewed-changes`, `change-review-state`, `flow-elements` and `diagram-index`.
- AC-06.1 in `confirm-email.spec.ts` failed once on `caf92cac` too and passed at its retry. It is not in the plan's list of known flakes.
- Decisions: D6, D7, D8. Open questions: none.

- Done: part 2. A finished text of 128,000 tokens adds 4 MB of the scripts and 92,000 nodes to the page, where it added 159 MB and 301,000 (Samples of part 2). AI-03.4 passed in 72 of 72 repeats over three sets, each at its first attempt; the app before it failed 2 of 24 on the same runners as the first of them. No limit changed.
- The room that is left is small: one of the 72 had a task of 50 ms, the limit itself (18.5 ms of marking in steps, 28.4 ms of other work), and two had one full collection of 53 and 59 ms outside any long task, which the test does not count. What is left to mark is mostly the page's elements. If AI-03.4 ever misses again, step 3 of the part's Code (sections far out of view not in the page) is what is next; the samples did not ask for it now.
- How: D5, and what a finished section was read as is forgotten once it is drawn. What the person wrote is drawn in the same way, so `message-text.svelte` is for the discussions alone and out of the panel.
- The size of the assistant's panel: 44,587 bytes of 45,000 on `ec1809c4`, after 46,041 on `4f032231`; the budget is as it was.
- The buttons in a text are drawn once off the page and copied (`answer-buttons.ts`, `copy-code-button.svelte`).
- `answer-section.svelte` stays a file of its own; folding it into `answer-text.svelte` would save few bytes and needs the file deleted.
- New tests: `answer-section-drawing.test.ts` (unit, same elements as the discussions' after every piece), `tests/server/assistant-answer-reading.spec.ts` (finding a word, copying all, the buttons, what a screen reader gets). A test cannot press the browser's own search bar: a script's search only selects what it finds, so the test looks that the word is found in a section out of view and that the chat stays there once it is scrolled to. That the bar itself scrolls there is only thought; `skipped-out-of-view.ts` is as it was.
- CI on `ec1809c4`: every check had passed when this was written but the gate `passed`, which was still queued. AC-06.1 in `confirm-email.spec.ts` failed once on `f42daa06` and passed at its retry. The commit with this text changes only the docs.
- The sampling job measures all three tests again. To compare two apps, its comment says what to add.

- Done: part 1. The log of each counted attempt of AI-03.4 (the text), PR-03.7 and PF-01.5 names the collections in its long tasks and the longest one outside them (`apps/web/tests/performance/garbage-collections.ts`), and a fixed piece of work is timed before and after each test. No limit, number of attempts or size of a measurement changed.
- Decisions: D1 to D5.
- Files: `garbage-collections.ts` and its test (`.test.ts`, since a `.spec.ts` there must hold a budget), the three speed specs, `canvas-speed-pages.ts`, `long-task-steps.ts`. Temporary (D4): `speed-samples.yml` and the count in `workflow-gates.test.ts`.
- Open questions: none.

### Samples of part 4

`651b5027` (run 53090964606), the app before (`906a96e4`) and with tables put on the page ahead of the view, five repeats of each on the same eight runners, every other runner began with the other app: EPYC 7763 (two), EPYC 9V74 (two), EPYC 9V45, Xeon 6975P-C (two), Xeon 8573C.

| What | App | Attempts over 50 ms | At worst | Dropped frames, mean |
|---|---|---|---|---|
| Presenting 500 tables at 35% | before | 2 of 42 | 62 ms | 1.2% |
| Presenting 500 tables at 35% | ahead | 1 of 41 | 72 ms | 1.6% |
| Presenting 2,000 tables at 35% | before | 0 of 40 | 50 ms or less | 2.1% |
| Presenting 2,000 tables at 35% | ahead | 2 of 40 | 55 ms | 3.5% |
| Presenting 2,000 tables at 15% (110 ms allowed) | before | 11 of 41 | 128 ms | 3.2% |
| Presenting 2,000 tables at 15% (110 ms allowed) | ahead | 20 of 43 | 147 ms | 5.0% |
| Following somebody (RT-08.7) | before | 14 of 49 | 81 ms | 11.6% |
| Following somebody (RT-08.7) | ahead | 18 of 52 | 83 ms | 13.2% |

- Repeats that failed, of 40: PF-01.5 none before and 2 ahead, RT-08.7 5 before and 6 ahead.
- Profiled, one run on each of the eight: the longest task at 500 tables and 35% was 31 to 62 ms before, 42 on average, and 41 to 70 ms ahead, 53 on average. Half of those before styled next to nothing, so they did not bring tables in.
- So the room that this part was to make is not there: an attempt in some twenty is still over, and the test holds since both of its attempts have to be.
- The samples on `4b79dcf8` (run 53086045006) compare nothing for PF-01.5: it measures the site's build, which Playwright makes of the files, and not the binary. The same holds for the presenting tests in the earlier sets, which compared no two apps.

### The whole suite on eight runners

All of `test:performance`, once on each (`c7dd6f18`, run 53096606005; the final code but for the words of the cards): Xeon 6975P-C (four), EPYC 7763 (two), EPYC 9V74, Xeon 8573C.

- 421 of 424 tests passed. AI-03.4 (both tests), PR-03.7 and PF-01.5 (all four) passed on all eight.
- RT-08.7 failed on both EPYC 7763, 51 and 52 ms at each attempt: the cause named above.
- RT-09.11 failed once, on a Xeon 6975P-C: a frame with a stroke of 3,000 points took 1.65 times one with 100 points, 1.5 allowed (see RT-09.11 in the bullets above).
- The browser names only tasks over 50 ms, so which tests come near 40 ms is not known. Over 50 ms within a limit of their own or at one attempt: panning with others' outlines, the pictures of a diagram, and the default view at 15%.

### Samples

Set 1 is `cf743023` (run 53017982782), 24 repeats with the trace and 24 without on the same runners. Set 2 is `d96673b2` (run 53023816901), 24 repeats with the trace. "Over" counts attempts over the test's own limit; a test fails when both of its attempts are over. PF-01.5 is its four tests together.

| Set, runner | Processor    | Fixed work, middle | AI-03.4 over | PR-03.7 over | PF-01.5 over | Tests failed           |
| ----------- | ------------ | ------------------ | ------------ | ------------ | ------------ | ---------------------- |
| 1.1         | Xeon 6975P-C | 9.5 ms             | 0            | 0            | 0            | 0                      |
| 1.2         | EPYC 9V45    | 9.5 ms             | 0            | 1 traced     | 0            | 0                      |
| 1.3         | EPYC 9V45    | 9.6 ms             | 0            | 0            | 0            | 0                      |
| 1.4         | Xeon 8573C   | 13.2 ms            | 1 untraced   | 1 untraced   | 1 traced     | 0                      |
| 1.5         | EPYC 7763    | 15.5 ms            | 2 untraced   | 0            | 0            | AI-03.4 once, untraced |
| 1.6         | EPYC 9V74    | 12.1 ms            | 1 traced     | 0            | 0            | 0                      |
| 1.7         | EPYC 7763    | 15.2 ms            | 0            | 1 untraced   | 0            | 0                      |
| 1.8         | EPYC 9V74    | 12.6 ms            | 0            | 0            | 0            | 0                      |
| 2.1         | EPYC 9V74    | 12.7 ms            | 0            | 2            | 0            | 0                      |
| 2.2         | Xeon 6975P-C | 9.5 ms             | 0            | 0            | 0            | 0                      |
| 2.3         | EPYC 9V74    | 12.7 ms            | 1            | 0            | 0            | 0                      |
| 2.4         | EPYC 7763    | 15.5 ms            | 0            | 3            | 0            | PR-03.7 once           |
| 2.5         | EPYC 9V45    | 11.1 ms            | 2            | 2            | 1            | AI-03.4 once           |
| 2.6         | EPYC 9V45    | 9.1 ms             | 0            | 0            | 0            | 0                      |
| 2.7         | EPYC 9V74    | 12.7 ms            | 1            | 3            | 0            | PR-03.7 once           |
| 2.8         | EPYC 7763    | 15.3 ms            | 1            | 4            | 1            | PR-03.7 twice          |

Causes of the failed tests: AI-03.4 on 1.5 was not traced (105 and 52 ms, 77 ms of the first in a `FrameRequestCallback`). AI-03.4 on 2.5: a full collection of 27 ms in a task of 54, then marking in steps, 137 ms in a task of 176. PR-03.7 on 2.4, 2.7 and 2.8: full collections of 31 to 52 ms in tasks of 59 to 111, except one attempt on 2.8, whose task of 52 ms had no collection.

### Measured

- **AI-03.4**, 53 traced attempts, 6 over. Every long task of those has a collection in it: a full one of 18 to 27 ms, or marking in steps of 31, 35 and 137 ms, on top of 25 to 43 ms of other work.
- In 9 of those 53 attempts one full collection took 66 to 129 ms and the browser told of no long task, only of a long frame of 84 to 155 ms with nothing named in it. The six of set 2 give their reason, "finalize incremental marking via task", and are marking for 59 to 116 ms, 30 to 57 of it the page's elements. So a passed test can still have a page that stood still.
- **PR-03.7**, 59 traced attempts, 15 over (one of them while opening the review, the others while it follows). Most of their long tasks are a full collection of 29 to 62 ms, "via stack guard", so in the middle of the app's work, with 2 to 39 ms of other work. Two are a young collection (41 and 54 ms), one is marking in steps (35 ms), two have no collection (51 and 52 ms, both on an EPYC 7763). An attempt has 25 to 32 young collections, the longest often 20 to 30 ms.
- **PF-01.5**, three attempts over, never both of a test: presenting 2,000 tables at 15% (149 ms of 110, about 92 of it collecting), a lasso on 500 at 35% (84 ms of 50) and presenting 500 at 35% (52 ms of 50), both without any collection. In the one of 84 ms the browser names 18 ms of script and 25 ms of drawing, and not the rest.
- `V8.InvokeApiInterruptCallbacks` in the traces of PR-03.7 is the start of the trace: 3 ms after it began, inside a `DevToolsSession` message (one run, `3307a9f4`). `longestTaskWorkOf` leaves such a task out now.

### Only thought

- That the browser counts no long task when a collection runs as a task of its own. It fits all 9 attempts. Then a miss of AI-03.4 is the chance that the collection falls into the page's own frame. **Part 2: count the longest full collection of each attempt too, not only passed or missed.**
- `V8.GC_MC_MARK_WEAK_CLOSURE_EPHEMERON_MARKING` does not prove many `WeakMap` entries: in the trace that was read it lasts as long as the whole marking loop it is in, also when that is short.
- PR-03.7 was over in 14 of 34 attempts of set 2 and in 3 of 51 of set 1, with the same app and the same trace. The fixed work was as fast in both, so it does not show what differed; it runs on one thread and the collector on several, so a busy machine is likely and not proven. **Compare only samples of one run**, never a cure with an older set.
- What the trace costs: in set 1, on the same runners, AI-03.4 and PR-03.7 were over in 2 of 50 attempts with it and 5 of 52 without, so it showed no cost there. Set 2 had no untraced attempts, so a cost on a busier machine is not ruled out. `COLLECTION_TRACING=off` measures without it; when a cure does not show, run both in one job as `speed-samples.yml` did in `cf743023`.

### Samples of part 2

`4f032231` (run 53032540290), only AI-03.4's text, traced, three repeats of the app before (`b540bd92`) and three after on each runner; every other runner began with the app after. The longest full collection of each attempt, in ms.

| Runner | Processor    | Fixed work, middle | Before             | After      | Tasks over 50 ms before               | After |
| ------ | ------------ | ------------------ | ------------------ | ---------- | ------------------------------------- | ----- |
| 1      | EPYC 9V74    | 12.3 ms            | 17, 19, 19         | 8, 7, 9    | none                                  | none  |
| 2      | EPYC 9V74    | 15.2 ms            | 21, 21, 26         | 11, 9, 9   | none                                  | none  |
| 3      | Xeon 8573C   | 10.6 ms            | 14, 17, 56         | 7, 7, 7    | none                                  | none  |
| 4      | EPYC 7763    | 15.8 ms            | 21, 23, 26, 20, 27 | 10, 10, 10 | 62; 55; 55 and 50; 149 (failed twice) | none  |
| 5      | EPYC 7763    | 15.5 ms            | 20, 19, 18         | 8, 8, 8    | none                                  | none  |
| 6      | EPYC 7763    | 15.9 ms            | 18, 139, 20        | 10, 8, 8   | none                                  | none  |
| 7      | EPYC 9V74    | 12.4 ms            | 71, 129, 17        | 8, 32, 7   | none                                  | none  |
| 8      | Xeon 6975P-C | 9.4 ms             | 16, 15, 15         | 7, 6, 42   | none                                  | none  |

- Together, in this set: the middle one 20 ms before and 8 after, the worst 139 and 42, over 50 ms 4 of 26 and none of 24. The longest young collection: 25 ms at worst before, 7 after.
- The two longest after it (32 and 42 ms) are nearly all marking of the page's elements. So what is left there is the number of elements.
- The browser names only tasks over 50 ms, so the longest task of an attempt without one is not known, only that it was at most that.

All three tests on `f42daa06` (run 53039207790), 24 repeats, traced, attempts over 50 ms: AI-03.4 none of 24 again, each at its first attempt; opening a review 2 of 60 (51 ms at worst); a review that follows 6 of 30 (102 ms); presenting 500 tables at 35% 2 of 26 (52 ms). Those at 2,000 tables have limits of their own.

All three tests on `ec1809c4` (run 53048991342), the same way: AI-03.4 none over 50 of 24, one at 50, each at its first attempt; opening a review 3 of 56 (64 ms); a review that follows 3 of 28 (108 ms), and PR-03.7 failed once of 24; presenting and a lasso on 500 tables none. The longest full collections of AI-03.4 were 53 and 49 ms on `f42daa06` and 59 and 11 here.

### Samples of part 3

PR-03.7 alone, traced, the app before (`20c299ef`) and after on the same 8 runners in each run; every other runner began with the app after. "Over" counts attempts with a task over 50 ms. The browser names only tasks over 50 ms, so the longest task of an attempt without one is known to be at most that.

| Commit, run             | App    | Repeats failed | Opening, first time | Opening, second time | Following                      |
| ----------------------- | ------ | -------------- | ------------------- | -------------------- | ------------------------------ |
| `caf92cac`, 53061013662 | before | 0 of 24        | 0 of 24 over        | 0 of 24 over         | 0 of 24 over, 50 ms at worst   |
| `caf92cac`, 53061013662 | after  | 0 of 24        | 0 of 26 over        | 0 of 26 over         | 2 of 26 over, 58 ms at worst   |
| `aba4f39a`, 53071873240 | before | 2 of 48        | 1 of 53 over, 75 ms | 2 of 53 over, 54 ms  | 5 of 53 over, 98 ms at worst   |
| `aba4f39a`, 53071873240 | after  | 1 of 48        | 1 of 52 over, 51 ms | 0 of 52 over         | 4 of 52 over, 105 ms at worst  |
| `9364b79c`, 53078203911 | before | 4 of 48        | 0 of 57 over        | 0 of 57 over         | 13 of 57 over, 111 ms at worst |
| `9364b79c`, 53078203911 | after  | 0 of 48        | 0 of 48 over        | 0 of 48 over         | 0 of 48 over                   |

- The last run had EPYC 7763 (two runners), EPYC 9V74 (two), EPYC 9V45, Xeon 6975P-C and Xeon 8573C (two). On the two EPYC 7763 the app before was over in 8 of 17 attempts.
- In an attempt of the last run, the middle one: 12 young collections after and 31 before, 0.3% and 3.0% of the frames dropped while following. The longest full collection was 51 ms at worst after and 91 before, outside any task the test counts, so a collection as a task of its own can still hold the page.
- What is left of each review: two documents are parsed (about 9 ms each in one trace) and the index is read whole.
