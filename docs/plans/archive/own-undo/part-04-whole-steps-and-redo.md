# Part 4: Whole steps and redo

## Goal

Big steps go back whole or not at all, and undo with redo ends where it began.

## Read first

1. This plan's README and part 3's Handoff.
2. RT-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Live editing in `docs/plans/09-core-interface.md` (the bullet Undo) and Undo is one's own in D26 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- Restore is `document.replace`; a change of dialect and an import are batches of many changes; code mode's steps are `DocumentChange` in the same history (`code_change`).
- Redo replays the operations today, which would run over what others set since.
- Do not wait for CI at the end of this part (README, Rules); step 4 of this file is older than that rule.
- Read the jobs `rust (ubuntu-latest)` and `server e2e` of the handover commit first: the first run with the tests of part 3 (`came_and_went_tests.rs`) and its two type files written by hand. Fix what failed in a commit of its own.
- Redo after an undo that went back only in part puts back only what that undo took back, and never fails for what stayed.
- `core.wasm` has 1,081 bytes left (470,919 of 472,000, D9). Taking the replay of operations out of redo may save some; make new code small first, and raise `coreGzipBytes` only with the numbers in Decisions.
- For part 5, to write into Handoff: undoing the large delete took 11.9 ms before part 1 and the roll back 13.3 ms after part 2, on two different runs. RT-05.7 allows 10%, so part 5 has to measure the code from before part 1 (`76ffc83c`) and the new one in one CI run.
- Begin with the check runs of the branch's newest commit (the handover after `c5e10154`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-core/src/editing/apply.rs`, `history.rs`, `revert.rs`, `crates/dbtablesketch-core/src/code_mode/document_change.rs`, `crates/dbtablesketch-core/src/editing/own_undo_tests.rs`.

1. **Mode `whole`** for these three: one change that no longer is as the step left it refuses the whole step with `conflict` and `details.user_id`. For Restore do not keep a second copy of the document to compare with: any batch of another person since is a conflict.
2. **Redo** is the same change with before and after exchanged. A redo in static mode gives the same document as the replay did, created ids included.
3. **Code mode's steps** follow the same rule for what they set, take away and order.
4. **Random steps** with fixed seeds: ten steps, ten undone, ten redone, equal apart from `meta.updated_at`; and with another person's batches in between, where each value they set last is still there.

## Steps

1. `git pull` on `feat/own-undo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-05.5's core side and RT-05.6 have Rust tests; a failing seed is printed.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The history keeps at most 500 steps, and memory for one step of 2,000 tables is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
