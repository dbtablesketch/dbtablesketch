# Part 4: Controls the keyboard reaches, and ready

## Goal

Whoever uses the keyboard sees what has the focus.

## Read first

1. This plan's README and part 3's Handoff.
2. Issue #1097 (`gh issue view 1097`).
3. D8 in `docs/plans/archive/after-beta-2/README.md`, about the group toolbar and the scroll.
4. TH-04 in `docs/plans/acceptance/` (`grep -rn`).
5. The files the Code section names.

## Known facts

- Tab between tables pans the view already: `apps/web/src/lib/features/canvas-ui/canvas-tab-order.ts` says the order, `canvas-view.svelte` pans.
- Svelte Flow puts every scroll of its wrapper back, so the browser's own scrolling to a focused element is lost there.
- The design preview scrolls for real.
- The new tests of PF-04.2 to PF-04.4 run for the first time on the starting commit, and so does the time of the first share image. Hold your first push until `js`, `server e2e` and `performance` have ended on it, and write that time in Handoff.
- TM-08.9 failed once on `7b94b175` and passed on `f3fd1582`. When it fails again, read its log before you call it a flake.
- #1261 (`discussion-badges`) is near its merge and changes `diagram-editor.svelte`, `canvas-view.svelte` and `diagram-canvas.svelte`. Merge develop in once it is merged, before the pull request is ready.
- Begin with the check runs of `0e621dbd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/e2e/canvas-focus-in-view.spec.ts` (new), `apps/web/src/lib/features/canvas/canvas-view.svelte`, a small module of its own beside it for the arithmetic, with a Vitest file, `CHANGELOG.md`.

1. **The test first, on both pages**: a selected group whose toolbar reaches past the right edge, Tab to its palette button; the same for a control past the bottom edge, and for a note's.
2. **If it fails on the real canvas**: when a control inside the canvas gets the focus from the keyboard (`:focus-visible`) and is out of view, pan by the smallest distance that shows it with a margin. A click pans nothing.
3. **A line in the changelog** for each repair a person can notice.

## Steps

1. `git pull` on `feat/large-diagram-pictures`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The new e2e test passes on the real canvas and on the design preview.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tab between tables, drags and clicks pan as before.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
