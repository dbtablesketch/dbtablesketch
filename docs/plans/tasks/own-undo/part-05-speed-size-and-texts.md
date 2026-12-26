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
