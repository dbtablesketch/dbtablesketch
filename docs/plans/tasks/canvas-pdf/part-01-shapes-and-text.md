# Part 1: Shapes and text

## Goal

The drawing of the image export can be written as a PDF with vector shapes and real text.

## Read first

1. This plan's README.
2. EX-15 and EX-11 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/canvas-ui/image-export/` writes only `rect`, `path`, `circle`, `text` with `tspan`, `g` with `transform`, `opacity` and `color`, `clipPath`, one shadow `filter` and the grid's `pattern`; `svg-icons.ts` has Lucide paths with arcs and `currentColor`.
- `apps/web/src/lib/features/docs/pdf/` has `pdf-file.ts` (objects and streams), `pdf-fonts.ts` (which glyphs, their widths, embedding), `font-sources.ts` and `read-pdf.ts`, which reads a file back with another reader.
- The fonts are Plex Sans 400 and 600 and Plex Mono 400. The canvas also has mono text at weight 600 (primary keys, the ends of lines) and italic text (an empty note).
- `withTextMeasurer` takes a `TextMeasurer`: the width of a text and the font's ascent and descent. `textSvg` places the baseline with it.
- Colors are `#rrggbb` or `rgb(r g b / a)` in `printColors`; look at what `readImageColors` gives for each theme before writing the reader.
- PDF has its origin at the bottom left and no arcs: a transform turns the page over, and an arc becomes curves.

## Code

Files: a new `apps/web/src/lib/features/diagram-pdf/` (`read-drawing.ts`, `path-operators.ts`, `draw-page.ts`, `pdf-text-measurer.ts`, `write-diagram-pdf.ts` and their tests), what both PDFs share stays in `features/docs/pdf/` or moves to `features/pdf-writer/` when that reads better; `font-sources.ts` and `font-addresses.ts` for mono at 600.

1. **`read-drawing.ts`**: reads the SVG text into elements. It knows only what our renderer writes, and throws on an element or attribute it does not know, so a new one in the renderer fails a test instead of missing in the PDF.
2. **`path-operators.ts`**: the path commands to `m`, `l`, `c` and `h`, relative ones and `A` too; rounded rectangles and circles as curves.
3. **`draw-page.ts`**: the elements to page content: transforms with `cm`, clips with `W n`, fills and strokes with color, width, caps, joins and dashes, opacity through `ExtGState`, text with its anchor and its suffix in another color, italic by slanting.
4. **Grid and shadow** as D3 says. The grid of a large diagram is thousands of lines: one path for all lines of a color.
5. **`pdf-text-measurer.ts`**: a `TextMeasurer` on `PdfFonts`, with the fonts loaded for the diagram's texts first.
6. **`write-diagram-pdf.ts`**: render data, options and a page size to a file, without the browser, so a unit test writes one.

## Steps

1. `git pull` on `feat/canvas-pdf`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-15.3 has a unit test that writes the online shop fixture and reads its names back with `readPdf`.
- A test goes over every element the renderer writes for a diagram with every kind of object.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The image export's tests pass unchanged.
- Tick this part in README Status and rewrite README Handoff.
