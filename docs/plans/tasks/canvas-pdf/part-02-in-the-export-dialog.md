# Part 2: In the export dialog

## Goal

A person picks PDF in the export dialog and gets the diagram.

## Read first

1. This plan's README and part 1's Handoff.
2. EX-15 and EX-11 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `features/import-export/export-formats.ts` is the registry of formats, with an `optionsKind` for the dialog's options; labels are in `en.ts` under the same ids.
- `editor-export-source.ts` writes the images: the scope's render data, the canvas's look and the colors are all there. `readImageColors` needs the page, so its answer goes to the worker.
- `features/docs/pdf/data-dictionary-file.ts` and `data-dictionary-worker.ts` show the worker: handing over in steps, progress, cancel.
- The dialog shows the size in pixels and refuses images over 25 megapixels (EX-07.3); a PDF has neither.
- `export-dialog-formats.spec.ts`, `export-every-format.spec.ts` and `export-design-preview.spec.ts` read the list of formats on both pages. The File > Export submenu comes from the registry too.
- D9 (2026-12-27, adviser), in place of D8 of part 1 and of the 10 mm in the Code section: on A4 and A3 a diagram is never drawn larger than at 100% (0.75 points for a pixel of the canvas); the margin stays half an inch as part 1 made it. Reason: one table filling an A3 sheet looks like no canvas, and shrinking is what the paper sizes are for. Change `pageLayoutOf` and its test, write D9 into Decisions, and add to EX-15.4 in `docs/plans/acceptance/03-import-export.md` that a small diagram is not enlarged past 100%.
- The layout is already `pageLayoutOf` in `write-diagram-pdf.ts`; the dialog needs the page's size before anything is written, so move it to `page-size.ts` without pulling the writer into the page's JavaScript.
- `writeDiagramPdf` names the characters no font has: say so to the person as the data dictionary's export does.
- `writeDiagramPdf` loads the fonts before it finds the scope empty: the dialog must not offer an empty scope, as for the other formats.
- Begin with the check runs of the branch's newest commit (the handover after `b0cff5d2`; its push cancels the run of the one before).

## Code

Files: `apps/web/src/lib/features/import-export/export-formats.ts`, `editor-export-source.ts`, `apps/web/src/lib/features/canvas-ui/export-dialog/` (`export-dialog.svelte`, `export-source.ts`), `apps/web/src/lib/features/diagram-pdf/` (`diagram-pdf-worker.ts`, `diagram-pdf-file.ts`, `page-size.ts`), `apps/web/src/lib/i18n/en.ts`, a new `apps/web/tests/e2e/export-diagram-pdf.spec.ts`, `CHANGELOG.md`.

1. **The format** `pdf` after `svg`, with an `optionsKind` of its own: Style (Online docs, Print) and Page size (Fit to diagram, A4, A3). In place of the pixels the dialog says the page's size.
2. **`page-size.ts`**: Fit to diagram is 0.75 points for each pixel of the canvas at 100%, with the image's margin; a side over 14,400 points makes the whole page smaller. A4 and A3 have a margin of 10 mm, are turned as fits better, and never enlarge a small diagram beyond 100%.
3. **The worker** gets the render data in steps, then writes; an error of it shows in the dialog as the other formats' errors do.
4. **The title** in the file's properties is the diagram's name.

## Steps

1. `git pull` on `feat/canvas-pdf`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-15.1 and EX-15.4 have tests that name them, with the whole diagram, a selection and a group.
- EX-11.1's test reads the new list on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The data dictionary's label still tells it apart from this PDF.
- Tick this part in README Status and rewrite README Handoff.
