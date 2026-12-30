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
