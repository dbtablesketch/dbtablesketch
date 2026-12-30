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
- Hold your first push until `js`, `performance`, every `e2e` and every `server e2e` job of CI run 52812178985 (part 6's head commit) have ended: it is the first run with that part's tests. Mend what failed there in a commit of its own.
- The profile needs no push: the `performance` job of run 52804158719 passed on part 5's code, and its artifacts are there for a while. `gh run view <run> --json jobs` and `gh run download <run> -n <name>` give what it kept.
- `performance` can fail on AI-03.4 "a text of 128,000 tokens" until #1438 is in `develop`. Merge `origin/develop` before your first push when it is.
- "Three runs one after the other" can be `gh run rerun <run> --job <id>` of the `performance` job alone on one commit, in place of three pushes.
- Begin with the check runs of `bd8e535a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
