# Part 3: The simulation, and ready

## Goal

The random runs that found the bug pass, the size holds, and the pull request can merge.

## Read first

1. This plan's README and part 2's Handoff.
2. `crates/dbtablesketch-core/src/dbml/edits/every_operation_tests.rs`.
3. How `LIVE_RUN_SEED` is read (`grep -rn LIVE_RUN_SEED crates`).
4. The files the Code section names.

## Known facts

- The seeds 379 and 622 met the bug when `Operations::any` could choose `diagram.lock` as well (answered with `None`). Without the lock among the choices the same seeds make other runs.
- The lock (#1519) changes `every_operation_tests.rs`. When it is in develop, merge develop in first; when it is not, say so and end blocked.
- The lock is in develop and merged in here, so nothing holds this part back.
- **Commit, and do not push while the run on `ce2c2a61` is open**: a push cancels it, and its `js` job measures `core.wasm`. Build the whole part first, with the small cargo tests through the shared lock. Then read that run: when `js` has its result, fix what it shows and push everything once. Only this last push has to be green before `gh pr ready`.
- Before the ready: `gh pr view 1534 --json mergeable`, and merge develop in when it conflicts.

## Code

Files: `crates/dbtablesketch-core/src/dbml/edits/every_operation_tests.rs`, `CHANGELOG.md`.

1. Let `Operations::any` choose `diagram.lock`, as the issue says, and run `code_simulation_tests` with each of the two seeds.
2. Keep the lock among the choices when the usual runs stay as fast as they are; else keep one test for each seed.
3. A seed that fails for another reason is named in Handoff with its smallest steps, and mended here only when it is the same cause.
4. One line in the changelog under `## [Unreleased]`, Fixed, for people who use the app.

## Steps

1. `git pull` on `fix/duplicate-relationship-lines`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The simulation passes with seeds 379 and 622 and the lock among its choices.
- `core.wasm` is within its budget, which did not change.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `git diff origin/develop -- performance-budgets.json` is empty.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
