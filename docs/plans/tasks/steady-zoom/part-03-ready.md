# Part 3: Ready

## Goal

The pull request can merge.

## Read first

1. This plan's README and part 2's Handoff.
2. Part 2's Handoff.
3. The files the Code section names.

## Known facts

- `steady-speed` merges first. When it is in develop, merge develop in; when it is not, write what is left into Handoff and end as "built, not ready".
- From the adviser, 2027-01-01 at 16:25:
  - Steady-speed is in develop (`c0964237`), and so are #1534 and #1566 since; develop is at `6fca43f9` and merges without a conflict. Merge it in first: `git fetch && git merge origin/develop -m "chore:[#1557] merge develop into fix/steady-zoom"`.
  - Do the whole part in one go and push once, now, without waiting for the run of `78bbbeba`: what ran on `c9198815` had no failure. That push replaces its CI, Docker, Release and Website runs, but not the samples (run 53124635847): a push without `speed-samples.yml` starts none that could replace them. Check that in the workflow's `concurrency` before you push.
  - Then wait for CI on the new head and for that run of the samples. Presenting must have failed in none of its 48 repeats (24 for each app); write the count into Handoff. A commit that changes only the plan starts CI anew, so write Handoff before the push as far as it goes, and put a late number in the description of the pull request instead.
  - All JavaScript is near its budget on develop: 1,168,573 of 1,170,000 bytes with #1566. This task takes away more than it adds; `js` shows it. Do not raise the budget, #1528 does.

## Code

Files: `.github/workflows/speed-samples.yml`, `scripts/ci/workflow-gates.test.ts`, `docs/plans/11-ui-architecture.md`.

1. **The workflow** taken out, with its count in the test.
2. **One paragraph** in `11-ui-architecture.md` beside the other speed rules: no number that changes with the view in a style that the whole canvas inherits.
3. **The description** of the pull request from what was measured.

## Steps

1. `git pull` on `fix/steady-zoom`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- `speed-samples.yml` is gone.
- The architecture doc has the rule.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `git diff origin/develop -- performance-budgets.json` is empty.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
