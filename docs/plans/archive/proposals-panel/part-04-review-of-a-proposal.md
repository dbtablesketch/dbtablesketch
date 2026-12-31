# Part 4: A proposal on the canvas

## Goal

What a proposal does is seen on the diagram as it is now, and nothing changes by looking.

## Read first

1. This plan's README and part 3's Handoff.
2. PR-03, PR-05.2, PR-05.3 and PR-07.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Review of changes in `docs/plans/11-ui-architecture.md`.
4. `patch.review` in `docs/plans/09-core-interface.md`, `first_changes`.
5. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/change-review/change-review-state.svelte.ts` takes `hasOwnIds`, `isShownWithoutFit`, `firstChanges`, `nameOf`, `applyReviewed` and `signal` since `assistant-panel`: read what each does there before adding anything. A stored proposal has its ids already, and `first_changes` goes along for "Edited since".
- `show` refuses a patch that does not run and shows nothing. A proposal that does not fit any more has to open all the same, with the reason in names and Apply off. What is drawn then: the diagram as it is, and the list from `first_changes`, which says what was meant.
- The review shows neither `edited_since` nor who sent it yet (Handoff of `assistant-panel`).
- The core's words have the id of an object that is gone, not its name: the names are in `first_changes`.
- PR-03.1 to PR-03.4 are tested in part by `change-review.spec.ts` and its pictures: name what those prove and add what is missing.
- Part 3 left two things to this part (its Handoff): the link `?proposal=` opens the review too, not only the panel, and nobody has looked at the pictures `proposals-outdated` and `proposals-ended`.
- #1422 (steadied tests, AI-03.4 among them) merges soon: merge `origin/develop` before your last push when it is in.
- Begin with the check runs of `b958c78b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/change-review/change-review-state.svelte.ts`, `reviewed-changes.ts`, `change-review-list.svelte`, `change-review-bar.svelte`, `apps/web/src/lib/features/proposals/proposal-review.ts` (new), `apps/web/src/lib/i18n/change-review-state-messages.ts`, `apps/web/tests/server/proposal-review.spec.ts`, `apps/web/tests/e2e/design-parity-proposal-review.spec.ts` (new).

1. **The request of a review**: what is there already (`hasOwnIds`, `firstChanges`, `applyReviewed`) with what a proposal still lacks, and today's as what is taken without them.
2. **"Edited since"** with the value then, now and proposed.
3. **A proposal that does not fit**: opened, said in names, and fit again after an undo of the delete by somebody else.
4. **The buttons** by level, changing while the review is open: Apply, Decline, Reopen.
5. **Exit** leaves selection, undo steps and save state as they were.
6. **Pictures** on the online shop in both themes.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-03.1 to PR-03.4, PR-03.6, PR-05.2 and PR-07.4 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The tests of Take to your AI and of the agent's tools are unchanged.
- Tick this part in README Status and rewrite README Handoff.
