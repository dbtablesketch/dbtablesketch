# Part 5: Speed, size and texts

## Goal

Static mode is as fast and as small as before, and the editor can say why a step was not taken back.

## Read first

1. This plan's README and part 4's Handoff.
2. RT-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The numbers of part 1 in Handoff.
4. The files the Code section names.

## Known facts

- Undo and redo are called from the shell's commands, and a failed request rejects with `CoreRequestError` (`code`, `details`).
- Nobody else can be in the editor yet, so the notices are tested with a core that answers `conflict`; `live-editor` tests them with two people.
- This is the last part: unlike the others it waits until every check on its head commit has passed (62, CodeQL too), then runs `gh pr ready 1117`.
- Read the check runs of the handover commit first: the first run with the tests of part 4 (`whole_steps_tests.rs`, `random_steps_tests.rs`, `own_steps_tests.rs`, `list_change.rs`) and `RedoResult.ts` written by hand. Fix what failed in a commit of its own.
- Speed (RT-05.7): build the code from before part 1 (`76ffc83c`) and the new one in one CI run and compare within it; numbers of two runs differ by more than 10% on their own. The old code needs only this one comparison: take the step that builds it out again before the pull request is ready, and keep the numbers in Handoff and the pull request. No timing on the laptop.
- Typed code now goes through `change_list`, object by object. Look at the `performance` job for typing in code mode at 2,000 tables (CM-03) beside the last run on `develop` (`c710327f`), and say both numbers in Handoff. A speed limit is never widened.
- `core.wasm` has 1,451 bytes left (470,549 of 472,000). The texts belong to the app's JavaScript (857,298 of 860,000 on `develop`).
- The pull request's description says no "Closes #1054"; it names the size limits that changed (`coreGzipBytes` 452,000 to 472,000) and why.
- RT-05.1 and the editor's side of RT-05.2, RT-05.3 and RT-05.5 with two people wait for `live-editor`; say so in the description.
- Begin with the check runs of the branch's newest commit (the handover after `a8d60bb4`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-core/examples/undo_speed.rs`, `apps/web/tests/performance/`, `apps/web/src/lib/i18n/en.ts`, the undo command, `CHANGELOG.md` only if a person can see something new.

1. **Speed**: the measurement of part 1 again, and a performance test in CI for undoing the delete of 2,000 tables; no more than 10% slower than before.
2. **Size**: `core.wasm` in its budget; make it smaller before raising anything.
3. **Texts** for the three refusals of RT-05.2, RT-05.3 and RT-05.5, from code, details and a function that gives a name for a user id; "someone" when there is none.
4. **The description** of the pull request.

## Steps

1. `git pull` on `feat/own-undo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- RT-05.7 has its tests and both numbers are in the pull request.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `09-core-interface.md` says what was built where it differs from the plan.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
