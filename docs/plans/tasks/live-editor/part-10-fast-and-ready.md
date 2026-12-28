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
- The run of `5288872c` came to its end with these failures, which are yours to mend first, in a commit of their own:
  - `live_old_diagrams.rs:125`, on Ubuntu, Windows and PostgreSQL alike: the diagram of the last release does not come out as the test expects. Find out whether the app or the test is wrong: a diagram that is changed by being opened would be a real fault.
  - RT-06.1 (`live-code.spec.ts:47`), twice: the scroll place in the code still moves by 60 (at most 2 allowed), exactly as before `view.elementAtHeight(0)`. So that mending did not reach the cause: take it out again if it does nothing, and say in Handoff what the cause was.
  - RT-07.8 (`live-pictures.spec.ts:192`), twice: `Expected: 1, Received: 0`, in the test of a diagram that becomes private within the 10 seconds.
  - `js`: 1,010,027 bytes of JavaScript, 27 over. Raise `totalGzipBytes` once, with the numbers, after everything of this part is in.
  - SH-05.6 (`private-embed.spec.ts:215`) failed once and passed the second time ("page has been closed" at a click): look at whether the click can come while the window closes itself, and mend the test if so.
- On Windows the test files after `live_old_diagrams` had no result, since `cargo test` stops at the first file that fails.
- CV-25.4 in `performance` fails now and then on a slow runner: run it again once, never widen it.
- `single-sign-on` (#1223) is in its last part too. If it is merged first, this pull request conflicts: merge develop in and do what both Handoffs say (`access_changes.tell(...)`, `can_change_access`, the two JavaScript sizes added up), with a Rust test for each `tell`.
- Begin with the check runs of `5288872c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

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
