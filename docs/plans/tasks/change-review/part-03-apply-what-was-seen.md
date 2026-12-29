# Part 3: Apply what was seen

## Goal

Apply does what the review listed, or nothing.

## Read first

1. This plan's README and part 2's Handoff.
2. Planned requests in `docs/plans/09-core-interface.md` (`patch.review`), the paragraph on applying.
3. D30 in `docs/plans/04-decisions.md`, Against a newer document, and Applying.
4. RT-05.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `apply_as_one_step` and how an import goes back whole: `crates/dbtablesketch-core/src/editing/apply.rs` (`is_whole`, `needs_whole_step`).
- In a live diagram the operations go out as a batch of this person; the server judges each by the level edit and may refuse the batch. The ids are already new, so nothing is given twice.
- `patch.apply` without `digest` stays as it is, for links and Import.
- `CoreSession.applyPatch` (`apps/web/src/lib/state/core-session.svelte.ts`) tells the code writer first, holds the playground's limit of tables and refreshes the summary: the new way needs all three. The table limit is checked before, not after.
- No run of this branch has ended yet: each push cancelled the one before. Hold your first push until the jobs on the commit you start from have ended, and mend what they found in a commit of its own. The Rust tests of parts 1 and 2, the conformance checks and the generated types get their first result there.
- `patch.apply` with a digest works out the review with the ids the operations have (`gives_ids: false`), since new ids give another digest.
- Begin with the check runs of `4ed5a280`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/editing/link_patch.rs`, `crates/dbtablesketch-core/src/editing/patch_review.rs`, `packages/core-protocol/src/requests.ts`, `packages/core-protocol/conformance/checks/`, `apps/web/src/lib/state/core-session.svelte.ts` with its test, `crates/dbtablesketch-core/tests/patch_review_apply.rs` (new), `crates/dbtablesketch-core/src/live/` (tests), `docs/plans/09-core-interface.md`.

1. **`patch.apply { ops, label, digest }`**: runs the review again, compares, then applies `ops` with the ids they have. Another digest fails with `conflict` and changes nothing.
2. **One undo step** that goes back whole or not at all, with the message there is for an import.
3. **`CoreSession.reviewPatch` and `applyReviewed`**, typed, with the refusals as `CoreRequestError`.
4. **AI-08.3**: the places in the review's `bytes` are those after Apply, on every fixture of part 1.
5. **Live**: two sessions in the simulated network, one applies while the other renames a table elsewhere (both stay), and one where the other changed what the review lists (`conflict`).

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/patch_review_apply.rs` names AI-08.3 and runs undo and redo on every fixture.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A diagram opened read-only refuses the request before anything is tried.
- Tick this part in README Status and rewrite README Handoff.
