# Part 5: The review, in the design preview

## Goal

A person sees at a glance what a patch would do.

## Read first

1. This plan's README and part 4's Handoff.
2. PR-03.1 to PR-03.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`) and AI-07.1 and AI-07.2 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`): the look to build towards.
3. Compare mode in `docs/plans/11-ui-architecture.md` (`grep -n -i compare`).
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/version-history/compare/` has almost all of it: `compareSides` (marks, counts, places and words), `change-list-rows.ts` and `change-list.svelte`, `ReadOnlyCanvas` with `changeMarks`, a core session of its own. `compare-mode.svelte` is about versions: share what is under it, and leave it as it is for its users.
- PR-03.1 wants more than compare mode has: a dashed outline for what is added and untouched ones faded. Give these to the review alone; `design-parity-version-compare.spec.ts` must pass unchanged.
- Words for changes: `apps/web/src/lib/features/version-history/compare/change-words.ts`. Named schemas and layout changes have none yet.
- The preview has no core of its own: its pair for compare mode is made in `apps/web/src/lib/features/design-preview/preview-comparison.ts` from the sample, since fixture files would add their size to the app.
- The first load has 178,355 of 190,000 bytes: the review is loaded when it is first opened, as `load-compare-mode.ts` does it, with the idle prefetch.
- Hold your first push until the jobs on the commit you start from have ended: the tests of parts 3 and 4 have no whole result yet. Mend what they found in a commit of its own.
- Begin with the check runs of `ff098cbf`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/change-review/` (new: `change-review.svelte`, `change-review-list.svelte`, `reviewed-changes.ts`, `load-change-review.ts`, `change-review.css`), `apps/web/src/lib/i18n/change-review-messages.ts` (new), `apps/web/src/lib/features/version-history/compare/` (what is shared), `apps/web/src/lib/features/design-preview/`, `apps/web/tests/e2e/change-review-preview.spec.ts`, `apps/web/tests/e2e/design-parity-change-review.spec.ts` (new).

1. **The canvas** with the diagram as it would be, removed objects at their place; color, sign and outline for each state.
2. **The list** beside it: each change with its old and new value, layout changes counted and shown on demand, the issues the changes would add or solve, Previous and Next.
3. **The bar**: the title, the counts, Apply and Close. Apply is disabled with its reason when there is nothing to apply or it does not fit.
4. **Escape** closes, focus goes back to where it was; keyboard, screen reader words and axe in both themes, and 320 pixels wide.
5. **A pixel comparison** of the preview's review in both themes.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `/d/online-shop?show=changes` shows the review, with Playwright tests and a pixel comparison.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The component takes props only, and no text in it names a chat, a proposal or an assistant.
- Tick this part in README Status and rewrite README Handoff.
