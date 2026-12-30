# Part 5: What gets lost, and new issues

## Goal

Nobody removes something with one click without having read its name.

## Read first

1. This plan's README and part 4's Handoff.
2. AI-05.2 and AI-05.3 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. `patch.review` in `docs/plans/09-core-interface.md`.
4. The files the Code section names.

## Known facts

- `patch.review` works on a copy: the issues before and after are what `validate` gives for both. For 2,000 tables look at what that costs before it is done with every review.
- Take to your AI, proposals and the agent's tools open the same review: the losses are of use there too and show there as well; their pictures change then, so look at them.
- `core.wasm` and `live-core.wasm` have budgets (`docs/plans/tasks/README.md` says how one is raised).

## Code

Files: `crates/dbtablesketch-core/src/` where `patch.review` is, with its tests, the protocol's types, `apps/web/src/lib/features/change-review/reviewed-changes.ts`, `apps/web/src/lib/features/change-review/change-review-list.svelte`, `apps/web/src/lib/features/assistant/suggestion-line.svelte`, `apps/web/src/lib/features/assistant/finding-card.svelte`, `apps/web/tests/server/assistant-losses.spec.ts` (new).

1. **The losses** by the core: tables, columns, relationships, enums, with those that go along with a table.
2. **Above the other changes**, with count and names, in all three places.
3. **Issues** the change adds and solves; a suggestion with new ones can still be applied.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-05.2 and AI-05.3 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A renamed table is no loss.
- Tick this part in README Status and rewrite README Handoff.
