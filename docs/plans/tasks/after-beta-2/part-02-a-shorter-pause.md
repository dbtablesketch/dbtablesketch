# Part 2: A shorter pause

## Goal

On a computer half as fast, an edit and a jump keep the page busy for well under 50 ms at a time (tasks A and B of part 1).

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

Files: `apps/web/src/lib/features/canvas/canvas-view.svelte` (the effect at line 510), `features/canvas/diagram-canvas.svelte` (the minimap's lists, lines 75 to 140), `features/shell/diagram-editor.svelte` (`issues`, line 1123), `features/issues/issues-panel.svelte` (`offsets`), `state/render-cache.svelte.ts` (`replace`).

1. **Lists made only when what they show changed.** The issues' list reads `index.entries`, so every edit makes it again for thousands of issues; the minimap's lists are made again for 2,000 tables by a new column name. Keep the old list, or each old entry, when its values are the same.
2. **Each piece in a task of its own**: taking the answer, the panels' lists, the canvas's build. The canvas comes first, since the person looks at it. Above `mostTablesOfSmallView` tables only; a small diagram goes on being drawn at once.
3. **`replace`**: compare without writing both sides as JSON text, for example field by field for the kinds of render data, with a test that names every field so that a new one cannot be forgotten.
4. **The canvas's build** in halves when it is still too long: the tables, then the lines.
5. **Nothing older wins**: work that waits is dropped when a newer answer came (`drawGeneration` is the pattern), and is finished before an export, an undo or a screenshot reads it. Unit tests for both.
6. The measuring test of part 1 stays until part 3 is done.

## Steps

1. `git pull` on `feat/after-beta-2`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Three slowed pages in a row have tasks A and B under 40 ms in both typings; the numbers are in Handoff.
- The usual pages, PF-01, CV-16 and CV-25.4 are no slower in the same job.
- The edit is on the diagram within CM-03.6's 250 ms.

## Review before ending

- No em-dash characters.
- No limit was raised and no try was added.
- Tick this part in README Status and rewrite README Handoff.
