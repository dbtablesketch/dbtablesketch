# canvas-pdf The diagram as a PDF (#1124)

The owner asked on 2026-12-27 for a PDF that looks like the canvas. The only PDF so far is the data dictionary, which has no drawing. The image export already draws the whole diagram as SVG with the canvas's geometry and colors, and the data dictionary has a PDF writer with embedded fonts. This task joins the two. It covers EX-15.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-pdf part N from docs/plans/tasks/canvas-pdf/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/canvas-pdf` | 2026-12-27 |
| Branch | `feat/canvas-pdf` from `origin/develop` at `83198648`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1124] summary` | 2026-12-27 |
| Pull request | #1129 (draft; part 3 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1124 (EX-15); part sub-issues #1126 to #1128 (label `part`) | 2026-12-27 |
| Criteria | EX-15.1 to EX-15.5, and EX-11.1, whose list of formats gets PDF (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/canvas-pdf`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1124] merge develop into feat/canvas-pdf"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/canvas-pdf/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The drawing stays the image export's: what the canvas looks like is not written a second time. WebP, PNG, JPG and SVG files stay byte for byte what they are.
- No new dependency: the PDF is written by the project's own writer.
- The PDF's code and fonts load only when a PDF is asked for. Nothing of it is in the first load.
- `totalGzipBytes` is nearly full (883,013 of 890,000 on 2026-12-27). It may be raised with the numbers in Handoff, after making the code small. Speed limits are never widened.
- The design preview's dialog is the same component, so it lists PDF too; the owner asked for the format. Nothing else in the preview changes.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-shapes-and-text.md` | opus | #1126 | A diagram's SVG becomes a PDF page, in code and tests (EX-15.3) |
| 2 | `part-02-in-the-export-dialog.md` | opus | #1127 | PDF under Image, with style and page size (EX-15.1, EX-15.4, EX-11.1) |
| 3 | `part-03-looks-and-speed.md` | opus | #1128 | The comparison with the PNG, the budget and the pull request ready (EX-15.2, EX-15.5) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Shapes and text (2026-12-27; CI on its commit not read yet)
- [x] Part 2 In the export dialog (2026-12-27; CI on its commit not read yet)
- [ ] Part 3 Looks and speed

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/canvas-pdf`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the PDF is made from the SVG that `diagramSvg` writes, by turning its few kinds of element into PDF operators. Reason: one drawing, so the PDF cannot differ from the canvas and the images.
- D3 (2026-12-27, adviser): `diagramSvg` runs in the worker that writes the PDF, with a text measurer that reads the PDF's own fonts. Reason: the canvas uses the system's fonts and the PDF embeds IBM Plex, whose widths differ; a name must be cut and a badge placed for the font that is drawn. The page stays free as well.
- D4 (2026-12-27, adviser): the grid is drawn as lines or dots, not as a repeating pattern, and a shadow as a few see-through shapes, not as a picture. Reason: readers show seams between the tiles of a pattern, and EX-15.3 wants no picture.
- D5 (2026-12-27, adviser): one diagram is one page; it is not cut over several sheets. Reason: the owner asked for the canvas's view; Fit to diagram is the default since it needs no shrinking.
- D6 (2026-12-27, adviser): a character that no embedded font has is treated as the data dictionary does it. Reason: one rule for both PDFs.
- D7 (2026-12-27, part 1): a name the canvas cuts is cut in the PDF too, so the test of EX-15.3 takes the whole name or its cut form, as the one of EX-08.1 does. Reason: the drawing is the image export's; two names of the online shop are cut.
- D8 (2026-12-27, part 1): on A4 and A3 a small diagram is made larger to fill the paper inside its half inch margin. Reason: EX-15.4 asks for whichever way makes it larger, with no upper limit.
- D9 (2026-12-27, adviser), in place of D8: on A4 and A3 a diagram is never drawn larger than at 100% (0.75 points for a pixel of the canvas); the margin stays half an inch. Reason: one table filling an A3 sheet looks like no canvas, and shrinking is what the paper sizes are for.
- D10 (2026-12-27, part 2): `totalGzipBytes` goes from 890,000 to 910,000, 905,520 measured on a local build. The strings a drawing has moved out of `en.ts` first, which made the new worker 20 kB instead of about 35. One worker for both PDFs would save about 5 kB more, but each PDF would then load the other's code.
- D11 (2026-12-27, part 2): characters no font has are named in the message after the download, since this PDF has no cover to say it on.

## Handoff

- Done: part 2. PDF is under Image in the export dialog and in File > Export,
  with Style and Page size; the dialog says the page in millimeters and, when
  the diagram is made smaller, its percent. The editor writes it for the whole
  diagram, a selection and a group; the preview lists it and says it comes with
  the editor, as for the other images.
- Local: `bun run check` passes and the app builds. Nobody has opened the
  dialog or a PDF from it in a browser yet.
- Not run yet, since tests run only in CI: `page-size.test.ts`,
  `diagram-pdf-file.test.ts`, `missing-characters.test.ts` and
  `export-diagram-pdf.spec.ts` (new); `write-diagram-pdf.test.ts`,
  `editor-export-source.test.ts`, `preview-export-source.test.ts`,
  `data-dictionary-file.test.ts`, `export-dialog-formats.spec.ts`,
  `export-design-preview.spec.ts`, `export-every-format.spec.ts`, `docs-pdf.spec.ts`
  and the website's `product-facts.test.ts` and `landing-page.spec.ts` (changed,
  or their code did).
- CI: part 2 found two failures of part 1 and fixed both. CodeQL
  (`js/bad-tag-filter` in `read-drawing.ts`) passes on `176d4374`, which reads
  tags without a pattern that looks like an HTML filter. `js` failed there on one
  test of `write-diagram-pdf.test.ts`, whose search for a broken number took the
  hexadecimal codes of the texts for an exponent; the page it printed has none,
  and the test now leaves the codes out. The e2e, performance and docker jobs had
  not finished on that commit. Part 3 first reads the check runs of part 2's last
  commit, `js` above all.
- Checked by the adviser on Checked by the adviser: the dialog, the worker, the shared caller and the size budget read; no fault found. Its tests had not finished in CI.
- Left: part 3 (the comparison with the PNG, EX-15.5's requests and long tasks,
  the pull request ready).
- For part 3: the page's side is `diagram-pdf-file.ts`, loaded by
  `load-diagram-pdf.ts`; it hands over 100 objects a task. `renderScope` gives
  the whole scope in one message before that, the likeliest long task with 500
  tables. The worker's file is `diagram-pdf-worker-<hash>.js`, for the test of
  what is loaded when. A shadow is eight see-through shapes (`shadowLayers` in
  `draw-page.ts`), the place to tune if the comparison is off. The paper around
  the drawing on A4 and A3 stays white, also with dark colors.
- For the adviser: EX-11.1 has PDF in its list and stays ticked, since its test
  reads the new list; EX-15.4 has D9's sentence.
- Decisions: D1 to D11.
- Files: `features/diagram-pdf/` (`page-size.ts`, `diagram-pdf-worker.ts`,
  `diagram-pdf-file.ts`, `load-diagram-pdf.ts`), `features/docs/pdf/`
  (`ask-pdf-worker.ts`, `fetch-font.ts` and `missing-characters.ts`, shared by
  both PDFs), `export-formats.ts`, `editor-export-source.ts`, `export-dialog/`,
  `i18n/drawing-messages.ts`, `product-facts.ts` of the website, `CHANGELOG.md`.
- Open questions: none.
