# steady-zoom A change of the zoom touches only what it changes (#1557)

Each change of the zoom styles the whole canvas again, since `--canvas-zoom` stands on its outer element and is inherited by everything, while only the connection dots use it. Following somebody whose zoom changes with each step fails RT-08.7 now and then for it, and with it the `performance` job of commits that have nothing to do with it.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue steady-zoom part N from docs/plans/tasks/steady-zoom/README.md.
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
| Worktree | `worktrees/steady-zoom` | 2027-01-01 |
| Branch | `fix/steady-zoom` from `origin/develop` at `f90ff476`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1557] summary` | 2027-01-01 |
| Pull request | #1561 (draft; part 3 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | bug #1557; part sub-issues #1558 to #1560 (label `part`) | 2027-01-01 |
| Criteria | RT-08.7 and PF-01.5 (ticked already; they stay so, and hold with room), CV-19.1 for the dots (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `fix/steady-zoom`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1557] merge develop into fix/steady-zoom"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/steady-zoom/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This branch stands on `feat/steady-speed` (#1503), which changes the same files: part 1 merges it in first (`git merge feat/steady-speed -m ...`), and this one merges after it. Change nothing that it brought.
- The limits in `performance-budgets.json`, the number of attempts and what is measured stay as they are; they are the owner's.
- What people see stays the same, while zooming and at rest: the design preview is the reference (CV-19), and no pixel comparison changes.
- `merge-changes`, `offline-app` and `guided-tour` are open beside this one; none changes `canvas-view.svelte`. Keep to the folder `features/canvas/`, `features/canvas-ui/` where the dots need it, and tests.
- CI has a long queue: a part commits as it goes and pushes once at its end.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-what-the-zoom-styles.md` | opus | #1558 | A test that counts what a change of the zoom styles, and the variable away from the canvas's outer element |
| 2 | `part-02-following-with-room.md` | opus | #1559 | The samples of RT-08.7 and PF-01.5 on many runners, before and after |
| 3 | `part-03-ready.md` | opus | #1560 | The sampling workflow gone, and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 What the zoom styles (2027-01-01; written and linted, CI on its commit still open, so the counts are not read yet: see Handoff)
- [ ] Part 2 Following with room (2027-01-01: prepared, not pushed; the samples and the counts are not read yet, see Handoff)
- [ ] Part 3 Ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/steady-zoom`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): no line in the changelog unless the samples show that zooming is smoother by what a person can notice. Reason: the changelog is written for users.
- D3 (2027-01-01, part 1): the tables that show their dots (pointer on them, selected, or a line is drawn) get the zoom at each step, on their own card; the see-through dots take theirs 200 ms after the last step, and not at all below 50%, where they are not there for the pointer. Reason: a see-through dot's size still decides where the pointer finds it, as in the design preview, so it may lag but not stay behind.
- D4 (2027-01-01, part 2): the see-through dots take their zoom from a style rule that only the dots match (`resting-dot-rule.ts`, one adopted style sheet per canvas), no longer from the canvas's outer element. Reason: it takes away the one styling of the whole canvas that was left 200 ms after the zoom stands still, and the samples then measure the final app.

## Handoff

- Done: part 1, and of part 2 everything but the numbers. Prepared, not pushed: the commits after `7eb8bdae` are only local, since a push cancels the run that is queued on it.
- CI on `7eb8bdae`, run 53107427659, read by the adviser on 2027-01-01 (step 1 of Left is done by this):
  - `performance` passed (job 164461486922, 55 tests). The counts of part 1: a step of the zoom from 50% styles 3 elements, and 1555 when everything inherits a number that changes with it (2579 are drawn); from 100% 3 and 633 (619 are drawn). So the quarter in the test has much room.
  - `e2e (app 1/6)` failed (job 164461487005) in `canvas-dot-size.spec.ts` alone, twice each, and both causes are in the test:
    - On the preview at all four zooms: it opens fitted to the view, at 45% in this window, not at 100%, so the presses lead to 10%, 10%, 45% and 90%. `ControlOrMeta+0` before the presses sets 100% on both pages (`change-review-preview.spec.ts` does it); wait for 100% to show, then press.
    - On the real canvas at 200%: "No uncovered row on the canvas". No whole row lies in view at that place; bring one there first (for example pan, or select a table and centre it), the same way on both pages. 25%, 50% and 100% passed.
  - Everything else had passed but one `server e2e` job that was still running.
- `fix/steady-speed` is in develop since `c0964237` (#1503). Merge develop in before the push: `git fetch && git merge origin/develop -m "chore:[#1557] merge develop into fix/steady-zoom"`.
- Part 2 changed: the see-through dots take their zoom from a style rule that only they match (D4), so no change of the zoom should style the whole canvas any more. `zoom-styles.spec.ts` now also counts one step together with the 500 ms after it, and expects less than half of the same with everything styled once more.
- Checked on the laptop: ESLint on the changed files of the app and `workflow-gates.test.ts` (31 pass). Not run yet, only CI can: svelte-check, the other unit tests and every Playwright test, among them `zoom-styles.spec.ts` and `canvas-dot-size.spec.ts` (which covers the size of the see-through dots at 50%, 100% and 200%).
- Left: for part 2, in this order (then part 3):
  1. Read the check runs of `7eb8bdae`. Its `performance` job owes the counts of part 1: `A step of the zoom from 50% styles N elements, and M when everything inherits a number that changes with it` (and from 100%). N is after, M stands for before. Write both here, and look at the quarter in the test against them; it was chosen without a run.
  2. Mend what failed there, then push once. That starts `.github/workflows/speed-samples.yml`. A push that changes only `docs/` measures nothing, but it runs the workflow too.
  3. The samples: four runners, six repeats of RT-08.7 and of the two pans of PF-01.5 with 500 tables for each app, so 24 of each. `before` is the app's code of `fa1eb57d`. On each runner both the server binary (RT-08.7) and the files that Playwright builds the site from (PF-01.5) are those of the app that is measured. Each log begins its app in the job's output with `<app> has --canvas-zoom in N files`: 1 for before, 0 for after; with anything else the comparison is void.
  4. Get the logs with `gh run download <run> --dir ~/prefetch/dbtablesketch/steady-zoom/samples` and write the table here: attempts over 50 ms, the longest task, dropped frames and repeats that failed, for each app and processor (the processor is in the job's output, not in the logs).
  5. If RT-08.7 still fails after the change, say what its long frames are made of.
- Part 3 takes `speed-samples.yml` out and sets the number of Chromium jobs in `scripts/ci/workflow-gates.test.ts` back from 7 to 6.
- Decisions: D1 to D4.
- Files: `apps/web/src/lib/features/canvas/resting-dot-rule.ts`, `canvas-view.svelte`, `canvas-geometry.ts`, `apps/web/tests/performance/zoom-styles.spec.ts`, `.github/workflows/speed-samples.yml`, `scripts/ci/workflow-gates.test.ts`, `docs/plans/11-ui-architecture.md`.
- Open questions: none.
