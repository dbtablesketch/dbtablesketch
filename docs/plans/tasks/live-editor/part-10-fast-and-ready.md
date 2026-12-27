# Part 10: Fast enough, and ready

## Goal

Live editing is fast on the largest diagram, and the milestone's biggest change is ready to merge.

## Read first

1. This plan's README and part 9's Handoff.
2. RT-01.2 and RT-01.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The `$comment` of `performance-budgets.json`.
4. RT-01.9's open point in the Handoff of `docs/plans/archive/live-server/README.md`.
5. The files the Code section names.

## Known facts

- 17 of 1,200 batches took over 20 ms on CI, 22 to 447 ms, at other places in each run; the time of the commit was not measured apart.
- `live.receive` behind 100 waiting batches took 129 ms on 2,000 tables, in the worker.
- Budgets of speed are set once from CI and are the owner's to widen.

## Code

Files: `apps/web/tests/performance/live-speed.spec.ts` (new, on the server build), `performance-budgets.json`, `crates/dbtablesketch-server/examples/live_batch_speed.rs`, `.github/workflows/ci.yml` when the performance job needs a server, `CHANGELOG.md`, `docs/plans/09-core-interface.md`, `docs/plans/06-data-model.md`.

1. **RT-01.2**: 500 tables, from the operation to the other's screen, for each of the three changes; the `live` budget from the worst CI run plus about 10%, never above 500 ms.
2. **RT-01.9 in the browser**: 10 changes a second on 2,000 tables, no main-thread task over 50 ms, while the reader pans too.
3. **RT-01.9 on the server**: measure running and committing apart; the 20 ms are for the batch's work, and the commit's wait for the disk is told beside it. When the work alone is over 20 ms, say so and leave it to the adviser.
4. **Everything once more**: read each criterion of this plan against its test, and the texts against the preview.
5. **The changelog** for people who host and who draw; the pull request's description.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- RT-01.2 and RT-01.9 have their tests in CI with budgets.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Handoff lists what `presence` and `discussions-live-and-mails` build on.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
