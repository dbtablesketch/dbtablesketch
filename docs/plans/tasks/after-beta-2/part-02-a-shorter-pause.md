# Part 2: A shorter pause

## Goal

Typing in the text of 2,000 tables passes its limit on a computer half as fast.

## Read first

1. This plan's README and part 1's Handoff.
2. Part 1's Handoff.
3. `drawing-steps.ts`, `drawingOrder` and `showPart` in `apps/web/src/lib/features/canvas/`.
4. The files the Code section names.

## Known facts

- This part measures, so it waits for the `performance` job of its own pushes and reads its log; it need not wait for the other checks (adviser, 2026-12-26).
- `showPart` makes new arrays of all nodes and edges and new sets of their ids in every step, up to some hundred steps for each jump.
- The adviser details this part from what part 1 finds.

## Code

Files: where part 1's numbers point, first `apps/web/src/lib/features/canvas/canvas-view.svelte` and `drawing-steps.ts`.

1. **Take away the largest cause** part 1 named, then measure again; go on until the slowed page stays under 50 ms.
2. **Keep the slowed page** in the spec as a printed number that fails nothing, so a later change shows.
3. **Take the tracing out again.**

## Steps

1. `git pull` on `feat/after-beta-2`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Three pages in a row have no task over 50 ms at a throttling rate of 2, and none over 35 ms without; the numbers are in Handoff.
- PF-01, CV-16 and CV-25.4 are no slower in the same job.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No limit was raised and no try was added.
- Tick this part in README Status and rewrite README Handoff.
