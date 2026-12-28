# Part 2: Drawn in steps

## Goal

Somebody who types never notices that a picture is made.

## Read first

1. This plan's README and part 1's Handoff.
2. PF-04 in `docs/plans/acceptance/07-platform.md`.
3. DM-01.6 in `docs/plans/acceptance/02-diagrams-and-storage.md` and SH-04.2 in `05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `rasterizeSvgLayers` paints layer by layer and writes a PNG in `png-writer-worker.ts`; the thumbnail needs WebP at a quality, and a second quality from the same pixels.
- Safari writes PNG when asked for WebP: `writeFile` in `rasterize-image.ts` refuses that today, and a thumbnail that cannot be written is dropped in silence. Keep both.
- `waitForIdle` is private to `share-image.ts`. A hidden page gets the next task instead of an idle moment.
- At 640 by 400 pixels the page's own layer is small, but its scale is far below 1: the text of 2,000 tables is still written and decoded.
- The session may close while the picture is drawn, but not before `render.get` was answered; `flush` waits for the whole drawing today, and has to only until then if the drawing needs no session afterwards.
- When the answer of `render.get` alone is over 50 ms, ask for it by parts (`renderScope` takes ids), or have it drawn from what the light index has when names cannot be read at that scale: part 1's numbers decide, and the choice goes into Decisions.
- Read the `performance` job of `6cb722a8` first: its log says whether the 133 ms before the share image are "writing JSON". If so, the bytes the server answered are used as they came, without writing the document again.
- Add `features/thumbnails/` and `features/sharing/share-image*` to `canvasPatterns` in `scripts/ci/changes.ts`, with its test, so that a later change of the pictures runs this test.
- The share image that is over 5 MiB is drawn whole twice. When it is cheap, choose the smaller size before the drawing (from the area, or from the size the last one had); otherwise leave it and say so in Handoff.
- The built modules for the typecheck are in `/Users/shibbir/Personal/db-design/worktrees/discussion-badges/apps/web/src/lib/core/wasm-modules/` (from CI, five folders): copy them here.
- `discussion-badges` part 3 runs beside this part, in `canvas-view.svelte` and `diagram-editor.svelte` among others: change neither here unless you must.
- Begin with the check runs of `6cb722a8`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/thumbnails/diagram-thumbnail-image.ts`, `thumbnail-uploader.ts` with its test, `apps/web/src/lib/features/canvas-ui/image-export/rasterize-image.ts`, `png-writer-worker.ts` (renamed to `image-writer-worker.ts` when it writes both), `diagram-svg.ts`, `apps/web/src/lib/features/sharing/share-image.ts`, a file of its own for `waitForIdle`, `apps/web/src/lib/features/live/picture-turn.ts` (its comment), `apps/web/tests/performance/pictures-speed.spec.ts`.

1. **The size without the drawing**: a function beside `diagramSvgLayers` that answers width and height from the plan alone, used by both pictures.
2. **`renderDiagramThumbnail`** in layers with a pause before each; WebP written in the worker, at 0.82, then 0.6 from the same pixels.
3. **`flush`**: a picture on its way goes on without idle pauses (D4).
4. **What part 1 named besides**, the largest first.
5. **The strict test** as PF-04.1 has it (public, alone, 60 seconds of typing in the code and of moving a table, both pictures sent at least once), and `picture-turn.ts` says that the wait is only about who sends them.

## Steps

1. `git pull` on `feat/large-diagram-pictures`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The test of part 1 passes with `budget.longestTaskMilliseconds` for a private and for a public diagram; this part waits for the `performance` job.
- `dashboard-thumbnails.spec.ts`, `live-pictures.spec.ts` and the share image's comparison pass unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The size of all JavaScript is in Handoff; the static build has nothing of it but what the image export needs.
- Tick this part in README Status and rewrite README Handoff.
