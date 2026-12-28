# Part 6: Order and checks

## Goal

The criteria fit together, and the adviser can write one plan after the other from them.

## Read first

1. This plan's README and part 5's Handoff.
2. Every criterion this branch adds (`git diff origin/develop -- docs/plans/acceptance`).
3. Building order of Phase 3 in `docs/plans/03-feature-scope.md`.
4. The files the Code section names.

## Known facts

- Phase 3 was built in tasks of 3 to 10 parts, two side by side, each on a branch of its own with files it does not share.

## Code

Files: this plan's README, `docs/plans/03-feature-scope.md`, `acceptance/README.md`, `scripts/roadmap/plan.ts` when it holds the features.

1. **Read them as one**: contradictions, the same thing under two IDs, a criterion no test can check, a right the matrix of D24 lacks.
2. **The order**: tasks with their criteria, what each needs, which two can run at once, for both milestones.
3. **What the owner may want to change**, as a list in Handoff with the choice made for each.
4. **The counts**, the roadmap's check, the description of the pull request.

## Steps

1. `git pull` on `docs/phase-4-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- `bun scripts/acceptance.ts` and the roadmap's check pass with every feature of Phase 4 and 4b.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The order names every criterion once (checked with a script).
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
