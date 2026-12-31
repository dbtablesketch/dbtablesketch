# Part 7: A smaller panel, every test run, and ready

## Goal

The panel is within its budget, every test of the plan has run, and the pull request is ready.

## Read first

1. This plan's README: Base, Rules, and the Handoff with its two tables of tests.
2. `scripts/bundle-size.ts` (`serverPanelTraces`, `assistantPanel`) and `performance-budgets.json` (`bundle`).
3. `apps/web/src/lib/features/assistant/` (`ls`, then only what the measurement points at).

## Known facts

- The branch has `feat/proposals-panel` at `7a3ec249` merged in since 2026-12-31 (with `develop` at `82899c85`). Only `CHANGELOG.md` conflicted.
- **The panel is too large**: 52,688 bytes gzip of `assistantPanelGzipBytes`, 45,000. Measured on `feat/canvas-threads`, which stands on this branch, so whether all of it is from here is not known: measure here first.
- No test of the parts 1 to 6 has run, and nobody has looked at the new things in a browser. The first load and `core.wasm` (about 1,600 bytes left before D26 added code) were not measured either.
- `src/lib/core/wasm-modules/` is not built in this worktree. CI's artifact `wasm-modules` of a run on this branch has the right ones; for the panel's size alone those of another worktree do.
- **Pushing is allowed again, but hold the first push until #1431 (`proposals-panel`) has merged into `develop`**: the queue of CI is long, and a run before that tests the same code twice. The adviser tells you in this tab when it has merged. Do everything local until then, commit it, and end your turn; you go on when the message comes.
- `feat/profile-photo` (#1487) merges before or after this one; both change `CHANGELOG.md` and the lists of tests.
- The speed tests fail on a slow runner of GitHub (#1485): the job `performance` prints its processor. When only that job fails, note the processor and the numbers in Handoff and run it again once. No limit is widened.

## Code

Files: `apps/web/src/lib/features/assistant/`, `apps/web/src/lib/features/change-review/` only where the panel pulls it in, `performance-budgets.json` only as the last resort, and whatever CI finds.

1. **Measure** which modules the panel's files hold now against `develop`: the build's own chunks by module, not a guess. Write the largest ones down in Handoff.
2. **Make it small**: what the panel holds twice, since another chunk has it already (the review's list, the names of changes, the registry of badges); what only some answers need (cards, the check of findings, the losses, the arrange card), loaded when the first such answer shows, with no jump in the layout; texts and icons that nothing uses.
3. **Only then the budget**, with the numbers before and after in Handoff (owner, 2026-12-24): as small as it fits, with about 3% of room.
4. **After #1431 has merged**: merge `develop`, take the rule "Local only for now" out of the README, push, open the draft pull request with `~/prefetch/dbtablesketch/assistant-findings/body.md` (title `feat:[#194] review a schema with the assistant, finding by finding`), and write its number into Base.
5. **Read every failed check**, mend them in one commit, and push as rarely as you can.

## Steps

1. `bun install` if `bun.lock` changed. Read the Handoff.
2. Follow the Code section, 1 to 3. Run the local checks the README names; `cargo clean` when Rust changed. Commit.
3. End your turn with one line that says the panel's size, when #1431 has not merged yet.
4. Follow the Code section, 4 and 5, once it has.
5. When every check on the head commit has passed, tick this part, rewrite Handoff, push (this last commit changes the plan alone), and run `gh pr ready` once its checks passed too.

## Done when

- The panel is within its budget, and Handoff has the sizes before and after.
- Every test in the Handoff's table ran and passed on the head commit.
- Every check on the head commit passes, and the pull request is ready.

## Review before ending

- No em-dash characters, no AI references in commits or the pull request.
- No test was made weaker to pass, and no speed limit was changed.
- Tick this part in README Status and rewrite README Handoff.
