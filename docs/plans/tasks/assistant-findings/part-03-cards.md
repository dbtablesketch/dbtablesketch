# Part 3: Findings as cards

## Goal

A review is a list of things one can look at, one by one, on the diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. AI-04.2, AI-04.3 and AI-04.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), DS-08 in `docs/plans/acceptance/05-sharing-teams.md`.
3. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/discussions/discussion-badges-layer.svelte` and `badge-places.ts` draw badges and know where they stand; Tab reaches them by `badge-tab-step.ts`.
- The change list with old and new values is `apps/web/src/lib/features/change-review/change-review-list.svelte`.
- The server checked each finding's change alone and says when it does not run; an unknown table's name shows as text.
- Dismissed is kept in the chat's storage, so it survives a reload and goes with `/new`.

## Code

Files: `apps/web/src/lib/features/assistant/finding-card.svelte`, `apps/web/src/lib/features/assistant/finding-badges.ts` (new), `apps/web/src/lib/features/assistant/assistant-message.svelte`, `apps/web/src/lib/features/discussions/discussion-badges-layer.svelte`, `apps/web/tests/server/assistant-findings.spec.ts`, `apps/web/tests/e2e/design-parity-assistant-findings.spec.ts` (new).

1. **The card**: title, reason, tables that locate, changes; without Apply when there is none or it does not run, with the reason.
2. **The badges**: open the first card of the table; none in image export, presentation and the static build.
3. **Dismiss** and Show dismissed.
4. **Thirty findings** stay readable: the list folds what is not looked at.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-04.2, AI-04.3 and AI-04.6 have tests that name them; the pictures are there in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The badges of discussions look and work as before.
- Tick this part in README Status and rewrite README Handoff.
