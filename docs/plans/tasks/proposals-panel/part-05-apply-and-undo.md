# Part 5: Apply, and its undo

## Goal

A person applies what they saw, everybody gets it as one change, and one undo takes it back.

## Read first

1. This plan's README and part 4's Handoff.
2. PR-04.1 to PR-04.4, PR-05.4 and PR-07.3 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), RT-05 there.
3. `live.expect_own` in `docs/plans/09-core-interface.md`.
4. D30 in `docs/plans/04-decisions.md`, Applying.
5. The files the Code section names.

## Known facts

- `live.expect_own` is planned and in no core yet, unless `proposals-server` made it: the tab chooses the `batch_id`, tells its core, and the batch that comes with this id is an own undo step. It is in `live-core.wasm` (budget 600,000, about 566,000 used), and not in `core.wasm`.
- The batch can come over the socket before the answer of the route, or after it, or the answer is lost: each order gives one undo step. An `expect_own` whose Apply failed is taken back.
- The editor's own waiting changes go out before Apply (`whenEditsSettle`), so that the digest is of what the server has.
- The undo that is refused as a whole, with who and the version's name: Restore has it (`apps/web/src/lib/features/version-history/`, RT-05.5).
- `followStep` (`features/assistant/applied-suggestions.ts`) follows an applied step of the assistant through undo and redo: PR-04.4's step can be followed the same way; move it out of the assistant's folder when both use it.
- 409 `review_outdated` shows the new review with its notice; `apply` in `ChangeReviewState` does that for `conflict` of the core.
- `performance` can fail on AI-03.4 "a text of 128,000 tokens" with a task over 50 ms: it failed on `develop` too (`8fce031f`), and #1438 mends it. Do not change it and do not wait for it.
- After an Apply that a lost connection ended, the person can try again: a request sent twice with the same `batchId` applies once, so keep the id for the second try.
- The laptop has little memory: run one check at a time, and leave the type check of everything to CI when it is short.
- Begin with the check runs of `ca8fcb3d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/live/`, the protocol's types, `apps/web/src/lib/state/core-session.svelte.ts`, `apps/web/src/lib/features/live/live-session.svelte.ts`, `apps/web/src/lib/features/proposals/apply-proposal.ts` (new), `apps/web/src/lib/features/change-review/change-review-state.svelte.ts`, `crates/dbtablesketch-core/tests/` for `live.expect_own`, `apps/web/tests/server/apply-proposal.spec.ts` (new).

1. **`live.expect_own`** with its Rust tests: each order, a batch that never comes, an id that is somebody else's.
2. **Apply** with `batch_id` and `digest`; every refusal of the route in words.
3. **The others** see "Omar applied the proposal <title>."; their waiting changes run after it or are refused with RT-01.7's notice.
4. **Undo**: whole, with Reopen offered; refused as a whole after somebody else's change, naming them and the version.
5. **PR-07.3**: an own token's proposal, and that no address applies.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-04.3, PR-04.4 and PR-07.3 have tests that name them, with two people.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path applies without a click in the review.
- Tick this part in README Status and rewrite README Handoff.
