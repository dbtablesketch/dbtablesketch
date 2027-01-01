# Part 3: Ready

## Goal

The pull request can merge.

## Read first

1. This plan's README and part 2's Handoff.
2. Part 2's Handoff.
3. The files the Code section names.

## Known facts

- `steady-speed` merges first. When it is in develop, merge develop in; when it is not, write what is left into Handoff and end as "built, not ready".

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
