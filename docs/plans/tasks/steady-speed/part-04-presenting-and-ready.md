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
