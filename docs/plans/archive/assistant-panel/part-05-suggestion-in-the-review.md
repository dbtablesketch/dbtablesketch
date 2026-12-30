# Part 5: A suggestion on the canvas

## Goal

What the assistant suggests is seen on the diagram as it is now, and nothing changes by looking.

## Read first

1. This plan's README and part 4's Handoff.
2. AI-07.1 to AI-07.3 and AI-03.3 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), PR-03.6 and PR-05.2 in `docs/plans/acceptance/05-sharing-teams.md`.
3. Review of changes in `docs/plans/11-ui-architecture.md`, and `docs/plans/archive/proposals-panel/README.md`, Handoff, when it is there.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/change-review/change-review-state.svelte.ts` takes operations, a title and what Apply does. A suggestion has its ids already (`gives_ids: false`). `proposals-panel` extends the same class for that: when it merged first, use what it made; else make it so that both can.
- Several parts are one list of operations in their order.
- `patch.review` answers the counts without drawing anything: the line of a message comes from there.
- A suggestion that does not fit any more opens with the reason and Apply off, as a proposal does.
- Part 3's commit had a whole run without a failure. Part 4's browser tests run for the first time on this part's starting commit: hold the first push until `js`, `rust tests (SQLite)`, `server tests (PostgreSQL 15)` and every `server e2e` shard there have ended, and look at `assistant-consent-phone-*.png`.
- This part builds the way into the review for operations that have their ids. `proposals-panel` is the next to use it, with what the server stores (`ops`, `first_changes`, a `digest` that goes back with the apply, and who sent it): give `ChangeReviewState` one way in that takes these too, without building anything of proposals. `docs/plans/tasks/proposals-server/README.md` on `feat/proposals-server`, Handoff, For `proposals-panel`, says what comes.
- The case of a Continue beside the old suggestion (Handoff, open for parts 5 and 6) begins here: View changes of the old suggestion while an answer goes on from it. Decide it in this part, since part 6 only adds Apply's undo.
- A review that is open while the chat ends (another account, a level that ended, the editor left) closes, and nothing can be applied from it.
- `proposals-server` (#1381) is about to merge. When it is on develop at the time of the push, merge it in first.
- Begin with the check runs of `159a4a1b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/assistant/suggestion-review.ts` (new), `apps/web/src/lib/features/assistant/suggestion-line.svelte`, `apps/web/src/lib/features/change-review/change-review-state.svelte.ts` when needed, `apps/web/tests/server/assistant-suggestion.spec.ts` (new).

1. **The counts** by the core, also for an answer whose words say something else.
2. **View changes** opens the review; Close leaves selection, undo steps and save state as they were.
3. **Another digest**: nothing applied, the new review with its notice; changes elsewhere do not stop it (two people).
4. **Left out, cut off, in words only**: what is offered then, and no View changes without a part.
5. **Keys**: none applies while the focus is in the field.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-07.1 to AI-07.3, AI-03.3 and AI-03.6 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The tests of Take to your AI, the agent's tools and proposals are unchanged.
- Tick this part in README Status and rewrite README Handoff.
