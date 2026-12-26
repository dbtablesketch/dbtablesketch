# Part 3: Less thrown away while drawing

## Goal

The browser's collection of memory during the drawing after a jump stays short enough for a computer half as fast (task C of part 1).

## Read first

1. This plan's README, with the lines about C and about what is thrown away in part 1's Handoff.
2. Part 2's Handoff.
3. `drawing-steps.ts`, `drawingOrder` and `showPart` in `apps/web/src/lib/features/canvas/`.

## Known facts

- This part measures, so it waits for the `performance` job of its own pushes and reads its log; it need not wait for the other checks (adviser, 2026-12-26).
- One full collection took 28.9 to 32.7 ms on the slowed pages, and the frame's or the step's own work came on top (42 to 53 ms together).
- Each drawing step gives Svelte Flow new lists of nodes and edges, and it makes its maps again for everything drawn. Read from the code, not measured apart.

## Code

Files: `apps/web/src/lib/features/canvas/canvas-view.svelte` (`showInBatches`, `showPart`), `drawing-steps.ts`, `relationship-line.svelte` and `relationship-edge.svelte` where the profile points, `apps/web/tests/performance/code-typing-speed.spec.ts`.

1. **Fewer hand-overs to Svelte Flow**: all lines after the tables in one or a few steps, not some with each step, if the look allows it: the nearest tables still come first, and no line shows without its tables.
2. **Room beside a collection**: a step's own work small enough that 33 ms of collecting and the step stay under 50 ms together, on the slowed page too.
3. **Measure each change apart**: how much memory a typing makes, and how long the longest collection is.
4. **Take the measuring out again**, but keep one slowed page in the spec whose longest task is printed and fails nothing, so a later change shows.

## Steps

1. `git pull` on `feat/after-beta-2`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Three slowed pages in a row have no task over 50 ms, and three usual ones none over 35 ms; the numbers are in Handoff.
- Drawing after a far jump takes no longer than before (1.4 s on a usual page).
- PF-01, CV-16 and CV-25.4 are no slower in the same job, and the pixel comparisons pass unchanged.

## Review before ending

- No em-dash characters.
- No limit was raised and no try was added.
- Tick this part in README Status and rewrite README Handoff.
