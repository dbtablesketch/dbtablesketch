# Part 3: Looks and speed

## Goal

The PDF looks like the canvas, and writing a large one does not hold the page up.

## Read first

1. This plan's README and part 2's Handoff.
2. EX-15 and EX-11 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `design-parity-image-export.spec.ts` and `design-parity-image-pages.ts` compare images of the export; CI has three shards for them.
- `pdfjs-dist` is there for the tests and can draw a page onto a canvas in the test's browser.
- `tests/performance/` has the data dictionary's PDF of a generated diagram with a budget `pdf` in `performance-budgets.json`; its comment says how a time is set from CI.
- Text differs between the PNG and the PDF since the fonts do, so the limit is set from what CI measures with the text left out, or on parts without text.

## Code

Files: a new `apps/web/tests/e2e/design-parity-diagram-pdf.spec.ts`, a new `apps/web/tests/performance/diagram-pdf-speed.spec.ts`, `performance-budgets.json`, what the comparison shows to be wrong in `apps/web/src/lib/features/diagram-pdf/`.

1. **The comparison**: the online shop with groups, notes, crow's foot ends, labels, a collapsed table and a locked one, in Online docs light, Online docs dark and Print. Look at both pictures from CI, not only at the number.
2. **Speed**: 500 tables with their relationships; the longest task on the page, and the time until the file is written, by the budget file's own rule.
3. **Hosts**: the requests while a PDF is written, as EX-09.3's test does.
4. **Sizes**: a file of 100 and of 500 tables, and the app's JavaScript before and after, in Handoff.

## Steps

1. `git pull` on `feat/canvas-pdf`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- EX-15.2 and EX-15.5 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The limit of the comparison is close to what CI measured, with the measured number beside it.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
