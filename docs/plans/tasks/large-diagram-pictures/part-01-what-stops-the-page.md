# Part 1: What stops the page

## Goal

The pause is measured where it happens, before anything is changed.

## Read first

1. This plan's README.
2. Issue #1245 (`gh issue view 1245`).
3. The top comments of `apps/web/src/lib/features/live/picture-turn.ts` and `apps/web/src/lib/features/thumbnails/thumbnail-uploader.ts`.
4. The files the Code section names.

## Known facts

- `renderDiagramThumbnail` (`apps/web/src/lib/features/thumbnails/diagram-thumbnail-image.ts`) asks the core for the whole diagram, writes the whole SVG twice (once only for its size), decodes and paints it in one go, and does the last again at a lower quality when the file is too large.
- The share image (`apps/web/src/lib/features/sharing/share-image.ts`) is drawn in layers already, but it gets the render data of the whole diagram in one message too, and it asks for the size with a first layer that plans everything.
- `noteServerSave` in `diagram-editor.svelte` starts both. Somebody alone sends them with each confirmed change, the thumbnail at most once a minute; with others here they wait for 10 quiet seconds.
- `presence-speed.spec.ts` opens a 2,000-table text on a server and types in it (`typeAndMeasure`, `live-speed-pages.ts`, `code-typing-pages.ts`), and reports the scripts of long frames.
- The `performance` job runs these against the server binary; the static build draws no thumbnail.

## Code

Files: `apps/web/tests/performance/pictures-speed.spec.ts` (new), `apps/web/tests/performance/live-speed-pages.ts` when a step is shared, `apps/web/playwright.config.ts` only when the new file is not picked up by itself.

1. **The page**: one person alone, a generated diagram of `budget.tableCount` tables on the server, its code beside the canvas.
2. **`measurePictures(page)`**: types until a thumbnail `PUT` was answered, and answers the longest tasks from the first letter until then, with the scripts of their long frames.
3. **Twice**: a private diagram (the thumbnail alone) and a public one (both pictures).
4. **For the log first**: this part prints the numbers and does not fail on them; part 2 makes the test strict with `budget.longestTaskMilliseconds`.
5. **Whether a worker can draw it**: what the building order wants measured (a table with its fonts in an `OffscreenCanvas` of a worker, in Chromium, Firefox and WebKit as far as CI has them), in words and numbers in Handoff; no code of it stays.
6. **Handoff** names each cause with its milliseconds: the answer of `render.get`, planning, writing, decoding, painting, reading the pixels, the file.

## Steps

1. `git pull` on `feat/large-diagram-pictures`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The `performance` job's log has both measurements, and Handoff the causes in the order of their size. This part waits for that job.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The test would fail today with the strict limit.
- Tick this part in README Status and rewrite README Handoff.
