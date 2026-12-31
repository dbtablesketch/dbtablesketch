# Part 8: The same in the design preview, and ready

## Goal

The preview does with a pin what the editor does, and every test of the task has passed.

## Read first

1. This plan's README and part 7's Handoff.
2. DS-13.3 and DS-13.5 in `docs/plans/acceptance/05-sharing-teams.md`, CV-19 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The preview (`/d/online-shop?show=threads`) has no drag of a pin, no Connect to and Disconnect, no right-click on a pin, and hides the pin of a thread that is open in the Threads tab (D27). The editor has all of them since parts 5 and 6.
- What takes the input is shared already: `pin-drag.ts`, `choosing-input.ts`, `choosing-line.svelte` and `thread-pins-layer.svelte`. `move-pin.svelte.ts` takes its places from ports.
- The plain preview without `?show=threads` stays as it is (D6): the pixel comparisons hold it.
- The branch stands on `feat/assistant-findings`. The adviser says when `develop` can be merged in and the pull request opened; until then work locally.
- No test of parts 1 to 7 has run. Handoff lists them by part.
- Steps 1 to 3 are for now. End with `Part 8 done` once the preview has it and it is committed; do not push, open no pull request and do not wait for CI. The adviser opens the pull request in a later session, after `feat/assistant-findings` has merged.

## Code

Files: `apps/web/src/lib/features/design-preview/preview-canvas-threads.svelte.ts`, `preview-thread-pins.svelte`, `preview-thread-bubble.svelte`, `load-preview-canvas-threads.ts`, `apps/web/src/lib/features/design-preview/canvas/preview-canvas.svelte`, `apps/web/tests/server/canvas-threads-preview.spec.ts`.

1. **Drag, Connect to, Disconnect and the right-click** in the preview, by the shared code.
2. **The pin of a thread in the tab** while the pins are hidden.
3. **The tests** of the preview, with the same steps as the editor's.
4. **CI**, once the adviser says so: the pull request with its description, every test of the eight parts, the sizes and the speed.

## Steps

1. Follow the Code section.
2. Run the local checks the README names.
3. Tick this part, rewrite Handoff and commit.
4. Once the adviser says so: push, open the pull request, mend what CI finds, and run `gh pr ready` when every check on the head commit has passed.

## Done when

- The preview and the editor do the same with a pin, in tests that name DS-13.3 and DS-13.5.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The plain preview is unchanged.
- Tick this part in README Status and rewrite README Handoff.
