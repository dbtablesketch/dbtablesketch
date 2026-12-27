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
- Nobody has seen the dialog or a PDF from it in a browser: put a picture of the dialog with PDF chosen (light, and at a phone's width) and the pictures of the comparison into CI's artifacts, as `start-page-templates` did with its pictures, and look at them.
- Look also at A4 and at a dark diagram: what is drawn has to be readable there.
- EX-15.5 says both modes: the test of the hosts runs on the static build and on the server build, whose content security policy the worker and its fonts must pass too.
- `totalGzipBytes` is 910,000 with 905,520 measured on a laptop: put the `js` job's own number into Handoff and the pull request, with the first load beside it.
- The pull request's description is written anew, for a reader who does not know the plan: what a person gets, sizes, times, what differs from the PNG, and a test plan as plain bullets. No "Closes #1124".
- Last part: every check on the head commit must have passed, CodeQL too, before `gh pr ready 1129`.
- Begin with the check runs of the branch's newest commit (the handover after `38858ea5`; its push cancels the run of the one before).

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
