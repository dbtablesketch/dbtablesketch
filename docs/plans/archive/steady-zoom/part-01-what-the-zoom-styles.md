# Part 1: What the zoom styles

## Goal

A step of the zoom no longer makes the browser style every table, line and column in view.

## Read first

1. This plan's README.
2. `apps/web/src/lib/features/canvas/canvas-view.svelte`: `styledZoom` (line 235 and 294), the style of the outer element (2868) and the dots (3141 to 3150).
3. The lines about RT-08.7 in `docs/plans/archive/steady-speed/README.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `--canvas-zoom` is used in three declarations of one rule, `.svelte-flow__handle.column-dot`: width, height and border. Every other element only inherits it.
- `viewForLayer.zoom` gives the same rounded number to layers by props: pins, badges, other people's pointers and drawings. Those change a few elements each and are meant to.
- `nodes/table-node.svelte` passes `zoom={canvas.zoom}` on for each table: look what of it changes an element at each step, and what only asks at a click.
- Below `restingDotsUnpaintedBelowZoom` the dots at rest are not painted at all, and above it most tables show theirs only when the pointer is on them or a line is drawn.
- `Performance.getMetrics` through CDP has `RecalcStyleCount` and `RecalcStyleDuration`; a trace's `UpdateLayoutTree` events have `elementCount`, which is what this part wants to see fall.
- The transform of the viewport changes at each step in any case. It styles one element and is not the problem.

## Code

Files: `apps/web/src/lib/features/canvas/canvas-view.svelte`, where the dots are drawn, a new `apps/web/tests/performance/zoom-styles.spec.ts`.

1. **The test first**: the 500-table diagram at 50% and 100%, ten small steps of the zoom with the wheel; the sum of `elementCount` of the trace's `UpdateLayoutTree` events for each step. Log it, and expect it to stay below a number that says "not the whole canvas", with its reason beside it.
2. **The variable where it is used**: in this order, the first that keeps the look at every step: on the dots that are shown, and only on those; or a rule that needs no number for each element (a dot drawn at its largest size and scaled by one element above it); or the new number only once the zoom rests, when nothing with a dot is shown meanwhile.
3. **Whatever else the test still counts** in `table-node.svelte` and the lines.

## Steps

1. `git pull` on `fix/steady-zoom`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The test of step 1 is there, with the counts before and after in Handoff.
- The dots' size on screen is tested at 25%, 50%, 100% and 200%, while a line is drawn and with the pointer on a table, on the canvas and in the design preview.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
