# Part 6: Arrange tables, and ready

## Goal

"Organize the layout" is a click of the person, and the assistant is whole.

## Read first

1. This plan's README and part 5's Handoff.
2. AI-06.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), CV-05 in `docs/plans/acceptance/01-canvas-editor.md`.
3. The Handoffs of parts 1 to 5 (`git log -p docs/plans/archive/assistant-findings/README.md`).
4. The files the Code section names.

## Known facts

- Reset all positions exists as a command and asks before it runs; the card is the question here. Locked tables stay.
- Laying out only some tables: look at whether the core's request takes a list of tables, and what the others do meanwhile.
- The changelog's entry for the assistant (from `assistant-panel`) gets the rest. `docs/wiki/` stays.
- `tests/server/assistant-losses.spec.ts` is part 5's; the attack texts of this part belong in the names of removed tables and columns too.
- **This part ends locally**: no push, no pull request, no `gh pr ready`, though GitHub has runners again: `proposals-panel` below this branch is tested first. Write the pull request's description to `~/prefetch/dbtablesketch/assistant-findings/body.md` (test plan as plain bullets, `#194`, `#192`, `#195` and `#196`, no "Closes"), tick the part and list in Handoff, by file, every test of the whole plan that has not run. The adviser pushes and opens the pull request.
- When the core has no request that lays out only some tables, say so in Decisions and take the smallest way that keeps the others where they are.
- A row of `website/lib/landing/feature-comparison.ts` for what is new, wrapped in `mergedAfter("0.1.0-beta.3", ...)`: read first what the assistant has there already.
- Another session works on the export dialog and the files. Leave those alone. One `cargo` command at a time, `cargo clean` at the end.

## Code

Files: `apps/web/src/lib/features/assistant/arrange-card.svelte` (new), `apps/web/tests/server/assistant-arrange.spec.ts`, `apps/web/tests/server/assistant-findings-keyboard.spec.ts` (new), `docs/plans/11-ui-architecture.md`, `CHANGELOG.md`.

1. **The card** for all tables or those it lists, one undo step, only on a click.
2. **By keyboard** and axe in both themes: actions, cards, badges, Review selected.
3. **The attack texts** in titles, reasons and names of findings, on the card, the badge and in the review.
4. **The docs** as it was built. Handoff has, criterion by criterion, which test proves it, and for `own-ai-key` and `canvas-threads` what changed in the panel and in the layer of badges.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- AI-06.7 has a test that names it; every criterion of Base has one.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No layout runs without a click.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
