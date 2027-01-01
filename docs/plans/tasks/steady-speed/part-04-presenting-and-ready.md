# Part 4: Presenting with room, and ready

## Goal

The pan of 500 tables at 35% while presenting has room below 50 ms, the whole suite passes on many runners, and the pull request can merge.

## Read first

1. This plan's README and part 3's Handoff.
2. PF-01.5 in the acceptance criteria (`grep -rn PF-01.5 docs/plans/acceptance`).
3. The files the Code section names.

## Known facts

- With five drawings the pan of 500 tables at 35% has 186 tables and about 200 lines in 4,672 elements, 5 to 8% dropped frames and one task of 52 or 54 ms in `perf-1490.txt` and `perf-1493.txt`. The same pan without drawings has 96 tables and passes with no long task.
- `canvas-threads` measures its own pan with 500 pins and is not on this branch.
- Hold your first push until the run on `9364b79c` has ended or has shown a failure, above all the `server e2e` shards (`change-review-follows.spec.ts`). Mend what it shows in a commit of its own. Write this part meanwhile.
- Merge develop in with your first push (`git fetch && git merge origin/develop -m "chore:[#1485] merge develop into feat/steady-speed"`, no conflict now): it has following and drawing together (#1482) and the threads on the canvas, which change the presentation and the canvas you measure.
- **One test more, RT-08.7** (`grep -rn "RT-08.7" apps/web/tests/performance`): following somebody who pans 500 tables had a task of 55 ms (`494a8f6d`) and one of 59 ms (`e4da340d`, Xeon 8573C) at the first attempt, 50 allowed, and passed on the retry. Its long frames are rendering and no script, as far as the log says, and nobody looked into it. Sample it together with PF-01.5 and mend it when the cause is the same (tables that come into view in one step); when it is another one, name it in Handoff with the numbers and leave it.
- **One small thing in the same files, in a commit of its own (CV-19)**: near an edge of the view the design preview scrolls while one draws or moves a drawing, and the editor does not (`scrollAtEdgeDuring` in `canvas-view.svelte`). Make the editor do as the preview does, with one behavior test that runs the same steps on both pages. Following somebody must not end by it, as dragging a table to the edge does not end it.
- The sampling of part 3 compared two apps on the same runners in one run. Do the same, since runs differ too much to compare across.
- Before `gh pr ready`, `speed-samples.yml` is gone, and the count in `workflow-gates.test.ts` is back. A green code commit is enough for `gh pr ready`: leave the last Status and Handoff uncommitted in the worktree after that, and say so in your end line; the adviser takes them into the fold.
- AC-06.1 in `confirm-email.spec.ts` is mended on `feat/diagram-lock`: when it fails here, run it again and change nothing.

## Code

Files: `apps/web/src/lib/features/presentation/`, `apps/web/src/lib/features/canvas/canvas-view.svelte`, `.github/workflows/ci.yml`, `docs/plans/11-ui-architecture.md` (what a later change must keep).

1. **What the long task is made of** in part 1's samples: a collection, tables that come into view in one step, or the drawings. Mend that; when it is tables coming into view, let fewer of them come in one frame.
2. **The whole suite on many runners**: the sampling job once with all of `test:performance`, one repeat on 8 runners. Handoff says what else is over 40 ms; a miss with a cause of its own is named there and not mended here.
3. **Take the sampling job out.** What part 1 logs stays.
4. One paragraph in `11-ui-architecture.md`: what makes long collections, and what the three places do against it.

## Steps

1. `git pull` on `feat/steady-speed`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- PF-01.5 passes in all repeats, and all of `test:performance` on 8 runners, or Handoff names each miss with its cause.
- The sampling job is gone from `ci.yml`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `git diff origin/develop -- performance-budgets.json` is empty.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
