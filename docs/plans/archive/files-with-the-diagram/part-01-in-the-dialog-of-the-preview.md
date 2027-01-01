# Part 1: In the dialog of the preview

## Goal

The owner can see both, and the way from a file to the app is known before anything is built on it.

## Read first

1. This plan's README.
2. EX-13 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. EX-14 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
4. D33 in `docs/plans/04-decisions.md`, Files that hold the diagram.
5. The files the Code section names.

## Known facts

- The dialog is `apps/web/src/lib/features/canvas-ui/export-dialog/export-dialog.svelte`. It keeps every option as `$state` while the page is open; `ExportOptions` and `ExportSource` are in `export-source.ts`, the formats in `apps/web/src/lib/features/import-export/export-formats.ts`, the words in `apps/web/src/lib/i18n/editor-messages.ts`, `exportDialog`.
- Every other option stays as it was chosen. This one starts anew each time the dialog opens (EX-13.1), at a value the page gives: the source is the place for it.
- A new format shows in File > Export and in every test that lists the formats: `export-every-format.spec.ts` (two builds), `export-dialog-formats.spec.ts`, `export-design-preview.spec.ts`. Find the others with `git grep -ln "exportFormats\|markdownForAi" -- apps/web`.
- `apps/web/playwright.config.ts` has Chromium alone. WebKit and Firefox can be installed in a CI job of this branch (`bunx playwright install --with-deps webkit firefox`).
- Work locally: nothing is pushed and no workflow is started (README, Local only for now). `git pull` and the check runs fall away. Another session works beside this one on the assistant's panel: leave that alone, and keep changes in `diagram-editor.svelte` small.
- **Step 4 of the Code section cannot be measured now**, since there are no runners and no Playwright runs on this laptop. Write the page and the test for it, ready to run in the three browsers, to `~/prefetch/dbtablesketch/files-with-the-diagram/from-the-disk/` with the lines of the job, and commit none of it. In Decisions write what the browsers' own documentation says about each question, with the source, marked "(verify)". The adviser runs it once there are runners, before part 6 is relied on. This goes before "with the run they came from" in Done when.
- The branch stands on `feat/docs-in-the-palette` and `feat/stable-and-beta-site`: the static app can be at `/app/` and at `/next/app/`, and names in the browser's storage go through `storageName(...)`. No test of `docs-in-the-palette` part 3 has run.

## Code

Files: `apps/web/src/lib/features/canvas-ui/export-dialog/export-dialog.svelte`, `export-source.ts`, `apps/web/src/lib/features/import-export/export-formats.ts`, `apps/web/src/lib/i18n/editor-messages.ts`, `apps/web/src/lib/features/design-preview/preview-export-source.ts`, `apps/web/tests/e2e/export-with-diagram-preview.spec.ts` (new).

1. **`holdsDiagramOption: boolean`** on a format, true for PNG and SVG, so no component names a format.
2. **The option**, a checkbox "Include the diagram" with its line under it, tied to it for a screen reader. `ExportSource.includesDiagramAtFirst()` gives where it starts; the preview says true.
3. **HTML file** under Code, with its line and the address it opens. The editor cannot write either yet and says so with the words it has for that (`notInEditorYet`); no unfinished option shows in the editor until its part.
4. **Measured in CI, in a job that does not stay**: a page from the disk with a small script that calls `location.replace("http://localhost:<port>/#snapshot=...")`, in Chromium, Firefox and WebKit, with a hash of 60,000 characters; whether the hash arrives whole; whether a script allowed by its hash in a `<meta>` policy runs from `file://`; whether a download from a `blob:` address works there. Write the results into Decisions, and change part 6's way when one of them says no.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The preview shows the option for PNG and SVG and for no other format, and the HTML file under Code, tested with Playwright.
- Decisions has the answers for the three browsers, with the run they came from.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The measuring job is gone from `ci.yml`.
- Tick this part in README Status and rewrite README Handoff.
