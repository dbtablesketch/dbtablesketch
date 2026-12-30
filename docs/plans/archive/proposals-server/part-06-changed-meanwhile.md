# Part 6: A diagram that changed meanwhile

## Goal

A proposal of last week meets today's diagram, and nothing unseen is applied.

## Read first

1. This plan's README and part 5's Handoff.
2. PR-05 and PR-04.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D30 in `docs/plans/04-decisions.md`, Against a newer document and Reading one.
4. The files the Code section names.

## Known facts

- `first_changes` stays as it was when the proposal was sent, over a reopening too: `edited_since` is measured from there.
- `edited_since` and the digest are the core's (`crates/dbtablesketch-core/src/editing/review_comparisons.rs`, `review_digest.rs`) and have tests there (`patch_review.rs`, `patch_review_digest.rs`): add the cases of PR-05.3 that are missing, on fixtures, and test the routes with the stored lists.
- What a proposal placed when it was sent can lie on something new by now. The review shows it so, and what was seen is applied: that is no failure.
- What was found out of place in the core is fixed there; `core.wasm` had 1,574 bytes left of its 488,000.
- Parts 3 and 4 passed on both databases on `a84d524f`. Part 5's tests run for the first time on this part's starting commit, on SQLite and on PostgreSQL: a failure there is this part's first commit. The `server e2e` shards and `performance` have not run to their end on this branch since develop was merged in: read them as well.
- The digest is judged on the document that `document_of` gives, which can have a DBML text, while the browser's review may have been made without one. PR-04.2 is tested for a diagram without a text at least; look whether one with a DBML text gives the same digest on both sides, and add that case if part 5 has none.
- `apply_proposal` answers `review_outdated` after five lost races (D18), so a client may get it without any difference in the review: a new review with the same digest then has to apply. A test of that belongs here if part 5 has none.
- Begin with the check runs of `86bf40df`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/tests/proposals_on_newer_diagrams.rs` (new), `crates/dbtablesketch-core/tests/patch_review.rs`, `crates/dbtablesketch-core/tests/patch_review_digest.rs`, and what turns out wrong.

1. **PR-05.1**: other tables added, moved and renamed, and a table of the proposal renamed; all of it is there afterwards.
2. **PR-05.2 on the server**: the table deleted, a second primary key; 409 with `op_index`, and after the undo of the delete it applies.
3. **PR-05.3**: a changed and a removed value with the one then, now and proposed; changes elsewhere and in the layout give no label.
4. **PR-05.4**: each case of the criterion, with the digest a browser would have sent.
5. **PR-04.6**: reopened after a decline, an expiry and an apply; not undone it answers `no_changes` or `proposal_does_not_fit`, one test for each.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-04.6, PR-05.1, PR-05.3 and PR-05.4 have tests that name them; PR-05.2 has its Rust test.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every case that is refused leaves no version and no batch.
- Tick this part in README Status and rewrite README Handoff.
