# Part 6: Many pins, and hidden ones

## Goal

A canvas full of threads can still be read and moved.

## Read first

1. This plan's README and part 5's Handoff.
2. DS-13.4 to DS-13.6, DS-08 and DS-03.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), PF-01.4 in `docs/plans/acceptance/07-platform.md`.
3. The files the Code section names.

## Known facts

- `ObstacleGrid` in `apps/web/src/lib/features/discussions/badge-places.ts` finds near boxes; `tests/performance/discussion-badges-speed.spec.ts` measures 500 badges on 2,000 tables, and its test data can have pins.
- Which pins are gathered depends on the zoom alone and not on the pan, so nothing jumps while one pans.
- The button stands beside Show comments on the canvas (CO-12.3, `apps/web/src/lib/features/canvas/canvas-controls.svelte`), which is about the comments of tables and columns: two icons and two names that nobody mixes up. DS-08's switch for badges is the pattern for remembering, and stays as it is.
- DS-08.3's and DS-07.4's tests say where no badge is: each gets a canvas thread.
- Work locally: do not push. The adviser pushes the branch after it has read a part; no pull request is open, so no CI runs on it.
- Each step of a drag builds the boxes of all notes and objects anew (`pinAt` in `thread-pins-on-canvas.svelte`), and the pins, the bubble and a new thread each work out `objectBoxes`. With 500 pins on 2,000 tables measure panning, zooming and a dragged pin, and share what is worked out twice.
- The speed job prints its processor once `develop` with #1484 is in the branch; one commit can pass on one runner and fail on another (#1485). Leave room under the budgets, and widen none.
- No size check has run since part 1. Keep what every editor loads small: the bubble, the drag and the gathering are loaded, not in the first load.

## Code

Files: `apps/web/src/lib/features/canvas-threads/gathered-pins.ts` and its test (new), `apps/web/src/lib/features/canvas-threads/thread-pins-layer.svelte`, `apps/web/src/lib/features/discussions/discussion-commands.ts`, the messages, `apps/web/tests/performance/canvas-threads-speed.spec.ts`, `apps/web/tests/server/canvas-threads-many.spec.ts` (new), the tests of DS-07.4 and DS-08.3.

1. **Resolved ones** faded, and whole again; **gathering** by zoom, the click that zooms in, the list for pins at one spot, both by keyboard.
2. **Show threads** in the canvas's tools, the View menu and the palette, remembered; what shows while pins are hidden.
3. **Nowhere else**: every place DS-13.5 names, a review of changes too.
4. **The speed** with 500 pins, 200 of them on tables.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-13.4 to DS-13.6 have tests that name them, and the `performance` job passes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No speed limit is widened.
- Tick this part in README Status and rewrite README Handoff.
