# Part 6: From the disk to the app

## Goal

A double click, and the diagram is there.

## Read first

1. This plan's README and part 5's Handoff.
2. EX-14 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. PG-07 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
4. Part 1's results in Decisions.
5. The files the Code section names.

## Known facts

- `snapshotLinkOf` in `apps/web/src/lib/features/diagram-links/snapshot-link.ts` makes the link and gives null above 64,000 characters: decide at the time of writing whether the file goes on by itself, so its script needs no compression.
- The app opens `#snapshot=` as a new diagram that is not saved. It is taken out of the address there; look that Back does not lead into a loop between file and app.
- Without a network the browser shows its own error page after `location.replace`. EX-14.4 wants our page instead: ask `navigator.onLine` first, and leave the page with a link "Open in DBTableSketch" where it says no.
- Save the diagram makes the `.dbts.json` from the data in the file: `DecompressionStream` and a `blob:` download, whose behavior from `file://` part 1 measured.
- Without JavaScript the page says so in a `<noscript>`, with the name and the number of tables visible all the same.
- Work locally: do not push. The adviser pushes the branch after each part it has read; no pull request is open, so no CI runs on it.
- The measurement of D7 has not run. Write the way to the app so that a no costs little: when `location.replace` from the disk does nothing, the button of part 5 still opens the app with the diagram, and when a `blob:` download does nothing, the page has said what else to do. Say in Handoff which lines rest on which answer of D7.
- D17: the hashes are constants. After the last change of the script or the style make them again with `page-hashes.ts` and compare them with what stands in `page-script.ts`.
- The page goes to the app by itself only when the diagram fits a link and the browser says it is online. A person who comes back with Back must not be sent on again: `location.replace` leaves no entry, but a restored page (`pageshow` with `persisted`) or a click on the button does.
- `navigator.onLine` can say yes without a network. The button and Save the diagram are on the page all the while, so the person is never left with nothing.
- The `<noscript>` says that the diagram opens only with JavaScript, and the button without it must not promise the diagram.
- Another session works on the canvas and the right panel (`canvas-threads`): leave those alone. This part needs no `cargo` command.

## Code

Files: `apps/web/src/lib/features/import-export/diagram-html/page-script.ts`, `write-diagram-html.ts`, `apps/web/tests/e2e/open-html-file.spec.ts` (new).

1. **The way to the app**, and what the page shows meanwhile.
2. **The page that stays**: too large, no network, no JavaScript, each with what to do in one sentence.
3. **Save the diagram** gives the bytes of EX-06.1, compared in the test on the large fixture.
4. **The test of EX-14.2**: a `file://` page and the static build, the documents equal apart from id and times, and a marker word from the diagram in no request.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-14.2 and EX-14.4 have Playwright tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The page never sends the diagram anywhere but behind the `#` of the address it names.
- Tick this part in README Status and rewrite README Handoff.
