# Part 8: The answer comes back

## Goal

Whatever a chat wrote around it, the changes are found, or the person learns why not.

## Read first

1. This plan's README and part 7's Handoff.
2. AI-10.4 to AI-10.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D8, D12 and D14 in `docs/plans/archive/patch-contract-and-prompts/README.md`.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/import-export/patch-input.ts` finds a patch that is the whole text, and one pair of code fences is taken off a pasted text. Here the text has words around any number of code blocks, some of them no JSON.
- The golden and the faulty answers are in `packages/core-protocol/fixtures/answers/`.
- Several blocks are one suggestion in their order, so an id made in the first is known in the third. A block with another `version` than 1 is refused as D8 has it.
- Nested 100,000 levels deep: count the depth before `JSON.parse` and before the core, whose reader stops at 128.
- Offering SQL or DBML to Import: the dialog opens with the text already in it, if it can take one; look at how a dropped file reaches it.
- Hold your first push until the jobs on the commit you start from have ended: the browser, pixel and live tests of parts 6 and 7 have no result yet. Mend what they found in a commit of its own.
- Begin with the check runs of `8d3150f7`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/take-to-ai/read-answer.ts` (new) with its test, `take-to-ai-dialog.svelte`, `take-to-ai-state.svelte.ts`, `apps/web/tests/e2e/take-to-ai-answer.spec.ts` (new).

1. **`readAnswer(text)`**: the operations of all patches, or none, or SQL or DBML with its text, or why it is refused (above 10 MB, too deep, another version, broken JSON with the line).
2. **Show changes** opens the review of part 6 with the label of D6; Close comes back to the dialog with the answer still in it.
3. **The messages** of AI-10.5 and AI-10.6, with the rule of D4 for ids that are not here.
4. **Below edit** the part for the answer is not there, and it comes and goes with the level.
5. **Tests**: every golden answer applied and undone; every faulty one leaves the diagram, its undo steps and its save state as they were.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-10.4 to AI-10.6 have Vitest and Playwright tests that name them, on the static build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No text from the answer is drawn as HTML or a link.
- Tick this part in README Status and rewrite README Handoff.
