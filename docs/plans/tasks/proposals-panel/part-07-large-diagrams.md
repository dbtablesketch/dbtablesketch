# Part 7: Large diagrams

## Goal

Opening a review and following others does not stop the page.

## Read first

1. This plan's README and part 6's Handoff.
2. PR-03.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), PF-01 and PF-04 in `docs/plans/acceptance/07-platform.md`.
3. `docs/plans/archive/change-review/README.md`, Handoff: the times.
4. The files the Code section names.

## Known facts

- `assistant-panel` changed two things since these numbers: the two documents are read without the check of a file (`readOwnDocument` in `reviewed-changes.ts`, D42 there), and counting is done in tasks of its own (D44). Measure anew first.
- Measured on CI before that: opening has a task of 192 ms the first time and 121 ms the second, and following 10 changes a second one of 130 ms. Each handles a worker's answer. No profile was made: make one first (the `performance` job keeps a trace), then change what it shows.
- The first place to look is `apps/web/src/lib/features/change-review/reviewed-changes.ts`, whose `compareSides` reads two whole documents. Ways: read them in the worker, take the lists from the core's answer, or do it in slices.
- The speed limits are the owner's: none is widened. The laptop runs no such test.

## Code

Files: `apps/web/src/lib/features/change-review/reviewed-changes.ts`, `apps/web/src/lib/features/version-history/compare/`, `apps/web/tests/performance/live-speed.spec.ts` or a file of its own beside it, and what the profile shows.

1. **The profile** from CI, and in Handoff what it says.
2. **Opening** with 200 of 2,000 tables changed, twice.
3. **Following** 10 changes a second with the review open.
4. **The test** fails above 50 ms for both, in the `performance` job, with PF-01's way to deal with a slow runner.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-03.7 has a test that names it and passes in three runs one after the other.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The compare mode of versions is not slower than before.
- Tick this part in README Status and rewrite README Handoff.
