# canvas-pdf The diagram as a PDF (#1124)

The owner asked on 2026-12-27 for a PDF that looks like the canvas. The only PDF so far is the data dictionary, which has no drawing. The image export already draws the whole diagram as SVG with the canvas's geometry and colors, and the data dictionary has a PDF writer with embedded fonts. This task joins the two. It covers EX-15.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-pdf part N from docs/plans/archive/canvas-pdf/README.md.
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
- [x] Part 3 Looks and speed (2026-12-27)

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
- D12 (2026-12-27, part 3): the `diagramPdf` budget is 600 ms and no task over 50 ms for 500 tables: 468 ms on CI, times 874 / 762 and plus about 10%, the rule of the data dictionary's PDF. The pixel comparison allows 0.007% of the pixels outside the texts (0.0045% measured at most) and 8 levels in a text's average color (6.3 measured). Reason: close to what CI measured; a missing grid alone changes 7.8% of an empty area.
- D13 (2026-12-27, part 3): the choices of the export dialog scroll inside its middle part. Reason: the picture of the dialog on a phone showed its title scrolled away and an empty strip under its buttons after a choice low in the list; the preview's dialog is the same component and gets the same fix.

## Handoff

- Done: part 3, the last one. EX-15.2 is tested by
  `design-parity-diagram-pdf.spec.ts` (Online docs light, dark and dark with
  dots, and Print) and EX-15.5 by `export-diagram-pdf.spec.ts` on the static
  build, `tests/server/export-diagram-pdf.spec.ts` on the server build and
  `diagram-pdf-speed.spec.ts`.
- CI: part 2's last commit (`70e04fc8`) passed every check, so nothing was fixed
  first; so did part 3's first commit (`caeefa51`). The pull request is made
  ready only when every check on the head commit has passed.
- Compared with the PNG: 0.0029% to 0.0045% of the pixels outside the texts
  differ, with 86% of the picture compared. The pictures were looked at, also
  A4 in the dark theme: all is readable.
- Speed on CI: 162 ms for 100 tables and 468 ms for 500, no long task in either,
  so `renderScope` in one message is no problem.
- Sizes: a PDF of 100 tables is 29,392 bytes and of 500 tables 73,320. All of
  the app's JavaScript went from 882,929 to 905,462 bytes (gzip, the `js` job;
  budget 910,000), the first load from 174,420 to 174,412.
- Fixed on the way: the export dialog on a small screen (D13). The import dialog
  is built the same way and may have the same fault; nobody has looked.
- `scripts/ci/changes.ts` runs the performance job for changes to
  `features/diagram-pdf/` too.
- For the adviser: EX-15.1 to EX-15.5 have tests that name them; tick them at the
  fold.
- Left: nothing in this plan; the adviser merges, folds and archives it.
- Decisions: D1 to D13.
- Files: `apps/web/tests/e2e/` (`design-parity-diagram-pdf.spec.ts`,
  `diagram-pdf-pictures.ts`, `export-diagram-pdf.spec.ts`,
  `export-diagram-pdf-pages.ts`), `apps/web/tests/server/export-diagram-pdf.spec.ts`,
  `apps/web/tests/performance/` (`diagram-pdf-speed.spec.ts`,
  `pdf-speed-pages.ts`, `pdf-speed.spec.ts`), `export-dialog.svelte`,
  `performance-budgets.json`, `scripts/ci/changes.ts`, `CHANGELOG.md`.
- Open questions: none.
