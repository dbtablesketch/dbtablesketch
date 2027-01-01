# Part 2: Changed, moved and found

## Goal

Everything else that looks for the line of a relationship finds the right one of two on the same columns.

## Read first

1. This plan's README and part 1's Handoff.
2. `crates/dbtablesketch-core/src/dbml/places.rs`, around line 174.
3. `crates/dbtablesketch-core/src/dbml/edits/follow_blocks.rs`, around line 218.
4. The files the Code section names.

## Known facts

- `places.rs` finds the relationship of a place in the code by its columns, with `find`, so it always gives the first of two.
- `follow_blocks.rs` compares `linked_ends` of known and new relationships.
- Where relationships are written is a setting of the diagram (CM-13): as `Ref` lines or in the column.
- The lock of a diagram (#1519) is in develop now (`f90ff476`). Merge develop in first (`git merge origin/develop -m "chore:[#1530] merge develop into fix/duplicate-relationship-lines"`); part 3 needs it.
- Decide the notice `LinkedBefore` as your Handoff says: told only for a line that the diagram has no relationship for. Say in Handoff what a person reads in each case.
- Begin with the check runs of `09c49ea7`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/dbml/places.rs`, `edits/follow_blocks.rs`, `edits/duplicate_relationship_tests.rs`.

1. Tests with two relationships on the same columns: change the kind, the name and the color of one; turn one around; delete the column they share; rename a table; change where relationships are written, both ways. The text after each is read again and has to say the diagram's relationships.
2. A test in the tests of `places.rs`: the place of each of the two leads to its own relationship.
3. Mend what fails with part 1's match, used from one place and not written a second time. What already works is only tested.

## Steps

1. `git pull` on `fix/duplicate-relationship-lines`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each change of step 1 has a test that passes, for either of the two.
- Handoff names the size of `core.wasm` before and after, from CI's `js` job.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
