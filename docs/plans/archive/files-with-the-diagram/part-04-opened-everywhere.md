# Part 4: Opened everywhere

## Goal

Dropping the picture is all a person has to know.

## Read first

1. This plan's README and part 3's Handoff.
2. EX-13 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. PG-09 in `docs/plans/acceptance/02-diagrams-and-storage.md` and IM-11 in `docs/plans/acceptance/03-import-export.md`.
4. The files the Code section names.

## Known facts

- Every way in goes through `openFileInEditor` (`apps/web/src/lib/features/diagrams/open-file-command.ts`) and `checkOpenedFile` (`opened-files.ts`); `openableExtensions` and `openPickerTypes` in `apps/web/src/lib/storage/file-storage.ts` say what the picker offers. The callers: `browser-diagram-list.svelte`, `launchpad-dialog.svelte`, `dashboard-start-page.svelte`, `diagram-docs-page.svelte`, `diagram-editor.svelte`.
- `openFileInEditor` keeps the opened file's handle for Save: for an image there is none (D5). `copyDocument` (`apps/web/src/lib/features/diagram-links/document-copy.ts`) gives a document a new id and marks it as not saved.
- On an open diagram a dropped `.dbts.json` goes to the Import dialog, and with Shift into a new tab (`importDroppedFile` in `diagram-editor.svelte`). An image does the same: the dialog gets the document that was in it, so nothing new is asked. EX-13.4's "asks as a `.dbts.json` does" is this.
- An SVG that is opened must not reach `<img>`, `innerHTML` or a `blob:` address on any way.
- Nothing bounds the size of the image file itself, and the reader takes it whole into memory: look at `file.size` before a byte is read, and refuse with a message of its own what is larger than any image the export dialog can write with a diagram of 64 MiB in it. Write the number and how it came about into Decisions.
- A file that is refused changes nothing on the page: no tab, no diagram in the browser, no handle kept.
- The landing page's row goes in with this part, in `mergedAfter("0.1.0-beta.3", ...)`; read what the comparison says of export and files first.
- `diagram-editor.svelte` is changed by other branches that wait for their tests: keep what you add there small and in one place.
- Work locally: nothing is pushed yet (README, Local only for now). Another session works on the assistant's panel and the review of changes: leave those alone. This part needs no `cargo` command.

## Code

Files: `apps/web/src/lib/features/diagrams/opened-files.ts`, `open-file-command.ts`, `apps/web/src/lib/storage/file-storage.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, the import flow, `apps/web/src/lib/i18n/en.ts` (what Open says it takes), `apps/web/tests/e2e/open-image-with-diagram.spec.ts`, `apps/web/tests/server/open-image-with-diagram.spec.ts` (new).

1. **A registry of what holds a diagram** (extension, reader), with images as its first entry and part 7's HTML file as the second; no growing list of ifs.
2. **Open, drop, Open a file** on both builds, and the Import dialog's own file picker.
3. **The round trip**: export with the option, open the file, compare the documents apart from id and times; for the whole diagram, a selection and a group.
4. **EX-13.6** with an SVG that has a script, an `onload`, an outside image and an entity that grows, with and without a diagram: no request, nothing runs, an answer within a second.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-13.4 has Playwright tests that name it on both builds.
- EX-13.6 has one that lists the page's requests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Save on a diagram from an image asks where, and never offers the image's file.
- Tick this part in README Status and rewrite README Handoff.
