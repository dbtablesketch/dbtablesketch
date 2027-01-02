# Part 2: A picture that holds it

## Goal

A picture carries the diagram when the person says so, and never otherwise.

## Read first

1. This plan's README and part 1's Handoff.
2. EX-13 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `writeImage` in `apps/web/src/lib/features/import-export/editor-export-source.ts` makes the file: `drawDiagramSvg` for both, then `rasterizeSvg` for pixels. The document of a scope is `session.exportFile("json", coreScopeFor(scope), {})`.
- The render and the document have to be of one moment: ask for both together, as the review of changes does with `Promise.all`, so no edit comes between.
- A PNG chunk is length, type, data and a CRC-32 over type and data. `iTXt`: keyword, 0, compression flag, method, language tag, 0, translated keyword, 0, text. The browser has no CRC-32: a table of 256 numbers is enough.
- `apps/web/src/lib/features/diagram-links/snapshot-link.ts` compresses with `CompressionStream` already.
- Whether the diagram is private: `serverStorage.accessOf(diagramId)?.visibility` in `apps/web/src/lib/features/shell/diagram-editor.svelte`. A diagram on a server that is not saved yet is private too. `/draw` has no server storage.
- What draws a thumbnail or a share image uses `rasterizeSvgLayers`, which no option reaches; EX-13.7's test guards that.
- The option starts from what the diagram is at that moment: read the visibility when the dialog opens, and take private whenever it is not known (a server that did not answer, a diagram not saved yet).
- When the diagram cannot be put into the image, nothing is downloaded and the dialog says so: never a picture without what the person asked for, and never one with it unasked.
- Leave the changelog line for what works in the editor after this part (PNG and SVG hold the diagram), and say nothing of opening them yet: part 4 adds that.
- Work locally: nothing is pushed yet (README, Local only for now), though GitHub has runners again: the branches below this one are tested first. Another session works on the core's `patch.review`, the review of changes and the assistant's cards: leave those alone, and run no `cargo` command, since this part needs none.

## Code

Files: `apps/web/src/lib/features/import-export/diagram-in-image/write-diagram-into-image.ts`, `png-chunks.ts` and their tests (new), `apps/web/src/lib/features/import-export/editor-export-source.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/e2e/export-with-diagram.spec.ts`, `apps/web/tests/server/export-with-diagram.spec.ts` (new).

1. **`pngChunks(bytes)`** walks a PNG's chunks with its bounds checked, for the writer, the reader and the tests.
2. **`writeDiagramIntoPng(image, document)`** and **`writeDiagramIntoSvg(svg, document)`** (D1, D2 of this plan's Decisions on the form).
3. **The start of the option** by EX-13.1, read each time the dialog opens.
4. **Tests.** A decoder that is not ours gives equal pixels: look for one the repository has already before adding one as a development dependency under a license D38 allows; the browser's `createImageBitmap` is a second one. An SVG with and without it drawn by the browser are equal pixel by pixel. Marker words in a comment, a sample row, the description and an object outside the scope, looked for in the file, in every unpacked chunk and in the metadata. A thumbnail and a share image taken from the server's requests have no `iTXt` chunk and no metadata, after an export with the option on.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-13.1, EX-13.2, EX-13.3 and EX-13.7 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- An export without the option is byte for byte what it was before this task, but for what the browser itself changes.
- Tick this part in README Status and rewrite README Handoff.
