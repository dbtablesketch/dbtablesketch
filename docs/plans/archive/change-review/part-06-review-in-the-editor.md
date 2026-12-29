# Part 6: The review in the editor

## Goal

Any code in the editor can hand over a patch, and the person decides.

## Read first

1. This plan's README and part 5's Handoff.
2. AI-07.3 and AI-07.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`) and PR-03.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Part 5's Handoff.
4. The files the Code section names.

## Known facts

- `compareWithCurrent` in `apps/web/src/lib/features/shell/diagram-editor.svelte` shows how a full screen goes over the editor and what closes it: a core restart, a conflict's Reload, another tab that takes over. That file is long: put the new state in a class of its own and only wire it there.
- `webmcp`, `proposals-panel` and `assistant-panel` call the same way in later: one function that takes a title, a patch and a label and resolves with applied, closed or a refusal. `webmcp` also asks whether a review is open.
- A live change from somebody else and one's own waiting batches change the diagram behind the review. The document's own changes reach the state classes by `changed` events.
- A level that drops below edit while the review is open: Apply goes, the review may stay.
- Hold your first push until the jobs on the commit you start from have ended: the review's unit, browser, axe, 320 pixel and pixel tests and those of compare mode have no result yet. Mend what they found in a commit of its own, before the editor's part builds on it.
- The preview is a file apart from the real editor, and `webmcp` is the next task that opens the review: name the one function it calls in Handoff.
- Begin with the check runs of `7806908f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/change-review/change-review-state.svelte.ts` (new) with its test, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/e2e/change-review.spec.ts` (new), `apps/web/tests/server/change-review-live.spec.ts` (new).

1. **`ChangeReviewState.show({ title, operations, undoLabel })`**: asks `patch.review` with `gives_ids` once, keeps the operations with their ids, and shows the review; every later look uses those ids.
2. **It follows the diagram** (D7): the review anew after a change, a notice when its digest is another one, and Apply with the digest that is on the screen.
3. **Apply**: `conflict` shows the new review and applies nothing; an operation that no longer fits disables Apply with the reason in names.
4. **After Apply** the review closes, the view goes to what is new, and Ctrl/Cmd+Z takes all of it back.
5. **Tests** by a hook that only the test build has, or through a patch in the page's own state: nothing saved or sent before Apply; two people, one of whom changes something listed and something else.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `change-review.spec.ts` passes on the static build and `change-review-live.spec.ts` on the server build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The selection, undo steps and save state after Close are those from before.
- Tick this part in README Status and rewrite README Handoff.
