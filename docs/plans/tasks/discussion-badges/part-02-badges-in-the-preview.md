# Part 2: Badges in the preview

## Goal

The owner can look at badges at every zoom at `/d/online-shop?show=discussion-badges`.

## Read first

1. This plan's README and part 1's Handoff.
2. DS-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Design preview parity in `docs/plans/11-ui-architecture.md`.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/canvas-ui/table-card/table-card.svelte` has the warning badge of CV-23.1 in the header; `selection-overlays.svelte` is a layer in diagram units with lines one screen pixel wide, drawn by both canvases.
- `detailForZoom` in `apps/web/src/lib/features/canvas/canvas-geometry.ts` gives the level; below 15% on large diagrams tables are rectangles on one canvas.
- Handles of relationships are at the left and right edges of the rows, resize handles at the corners of a selected note and at the right edge of a table: a badge above the top right corner meets neither. Look at a collapsed group and at two tables that touch.
- `presence` draws outlines with names and pointers of others in a layer of its own (`OtherPeopleLayer` in `canvas-view.svelte`, `other-selections.svelte`; `?show=people` in the preview), loaded only when needed. Take it as the pattern, and look at a badge on a table that somebody else has selected: neither covers the other's text.
- The order of Tab over the canvas is `apps/web/src/lib/features/canvas-ui/canvas-tab-order.ts`.

## Code

Files: `apps/web/src/lib/features/discussions/discussion-badges-layer.svelte`, `apps/web/src/lib/features/discussions/discussion-badge.svelte`, `apps/web/src/lib/features/discussions/badge-places.ts` (new, with a Vitest file), `apps/web/src/lib/features/design-preview/canvas/preview-canvas.svelte`, `preview-discussions.ts`, `preview-editor.svelte`, `apps/web/tests/server/discussions-badges-preview.spec.ts` (new).

1. **`badge-places.ts`**: the place of each badge from the boxes of the light index, the same size on the screen from 50% up and shrinking with the canvas below that.
2. **`discussion-badge.svelte`**: a button with the number (99+ above), a dot for unread, and its name as DS-03.2 has it; a click selects nothing and starts no drag.
3. **The layer** shows only those in view.
4. **By keyboard**: a badge comes right after its object in the order of Tab.
5. **The preview** with one, several and unread ones on each kind; light and dark, axe.

## Steps

1. `git pull` on `feat/discussion-badges`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A test walks over each level of detail and finds badges only where columns' names are drawn; a pixel comparison with the badges hidden shows the same canvas as before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No badge covers a name, a key, a handle or the warning badge, at 100% and at the lowest zoom that shows it.
- Tick this part in README Status and rewrite README Handoff.
