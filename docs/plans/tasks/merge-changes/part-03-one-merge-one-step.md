# Part 3: One merge, one step

## Goal

The document holds both sides after one request, and has mine back after one undo.

## Read first

1. This plan's README and part 2's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. RT-01.6 in `docs/plans/acceptance/05-sharing-teams.md`.
4. Part 2's Handoff.
5. The files the Code section names.

## Known facts

- Rules that two changes break together, each fine alone: a second primary key on a table; a column that uses an enum the other side deleted; an index, a check, a relationship or a group membership of something deleted; a relationship whose ends no longer match. `ChangeChecks` in `editing/change_checks.rs` and `revert_fit.rs` know most of them, and `file_format` refuses the rest when reading.
- Such a pair is one conflict (D4 of this plan): Mine leaves out the other's half, Theirs leaves out mine. So a conflict may hold a change of `mine` that has to go, which a revert of the changes from `base` to `mine` gives.
- `merge.review` has to find them too, so it tries the merge on a copy, as `patch.review` does with `try_operations`.
- `apply_whole_as_one_step` in `editing/apply.rs` makes one step with a label out of many changes. An undo in the static app is never partial, since nobody else edits.
- The answer of `apply` tells the canvas what changed: for hundreds of objects look at what `import.apply` does.
- The run on `5a82a322` was cancelled by the push after it, so the run on `175e6c41` is the first that tests the smaller merge code. Hold your first push until `rust (ubuntu-latest)`, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` on it have ended, and mend what they show in a commit of its own. Write this part meanwhile.
- Two failures of DM-12.5 in the server tests (SQLite and PostgreSQL 15) are the lock's, seen on its `b5f8ea28` and mended in `feat/diagram-lock`, not pushed yet: do not mend them here. Merge that branch in again once its part 6 is pushed.
- Part 2's Handoff says which rules are missing, and that a line between two tables deleted by the same side is in the conflicts of both tables: these need one choice, since no choice may lead to a second question.
- `core.wasm` has about 1,900 bytes left of 501,000 for parts 3 and 4 together. Make the code small first; if it still does not fit, raise the budget by what is needed and write the numbers in Handoff. #1530 will need a few hundred bytes of it later.
- The weekly usage of the owner's account is near its limit until 08:00 on 2027-01-01. If the adviser tells you to stop, commit what you have, write Handoff and end.
- Begin with the check runs of `175e6c41`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/merging/apply_merge.rs`, `broken_rules.rs` (new), `merge_requests.rs`, `conflicts.rs`, `crates/dbtablesketch-core/tests/merge_apply.rs`, `merge_rules.rs` (new), fixtures, `docs/plans/09-core-interface.md` (both rows move from Planned requests to Tools).

1. **`merge.apply { base, other, choices, label }`**: the review is made again from the same three, and `choices` must name each of its conflicts with `mine` or `other`, or it fails with `invalid_request`; one it does not know fails too.
2. **Broken rules** as conflicts in the review, each with both sides in words that the app can say: the codes, the ids and the names.
3. **One step** with the label; undo and redo give the very bytes from before and after.
4. **Nothing half done**: a failure in the middle leaves the document as it was.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-19.5's undo has a Rust test that names it: the text before the merge and after its undo is equal byte for byte.
- Each broken rule has a fixture with Mine and one with Theirs, and both results pass `read_document` and have no new error in Issues.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No choice of any fixture leads to a second question: a test tries every combination of a fixture with three conflicts.
- Tick this part in README Status and rewrite README Handoff.
