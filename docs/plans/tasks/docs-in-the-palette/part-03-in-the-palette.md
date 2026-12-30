# Part 3: In the palette, and ready

## Goal

A person finds the docs where they already type.

## Read first

1. This plan's README and part 2's Handoff.
2. NV-12 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. NV-03.1 and NV-08.2 in the same file, WS-04.3 in `docs/plans/acceptance/08-distribution-website.md` and EX-14.3 in `docs/plans/acceptance/03-import-export.md`.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/canvas-ui/command-palette.svelte` builds its entries in one `$derived`, with an effect and a sequence number for answers that come later (`columnSearchSequence`): the docs' file is another such answer. `entry.group` decides the font and the heading; `labels.groups` is in `apps/web/src/lib/i18n/en.ts`, `commandPalette`, whose description and placeholder name what is searched.
- The entry runs in `onCloseAutoFocus`, after the dialog has closed; the command that opens the docs calls `window.open(..., "_blank", "noopener")` from there today, so a new tab is allowed.
- The site's address: `stable-and-beta-site` part 4 made one function of version, channel and mode (`apps/web/src/lib/site-address.ts`). The file has addresses below `/docs/`; join both in one place. Without that file on develop, `docsUrl` in `apps/web/src/lib/app-info.ts` is the address.
- The file is asked for when the first letter is typed, not when the palette opens. A second letter before the answer must not ask again, and an answer after the palette has closed is kept.
- The tests that see the requests of a page: `apps/web/tests/e2e/offline-same-origin.spec.ts` and `offline-pages.ts` for the static build, `apps/web/tests/server/` for the server's. The palette's tests are `apps/web/tests/e2e/command-palette.spec.ts` and `switch-diagram.spec.ts`; `apps/web/tests/server/diagrams-switching.spec.ts` opens it on a server.
- Tests that count the palette's results or take the last one may now see a Help group: look for them (`grep -rln "command-palette\|commandPalette" apps/web/tests`). The pixel comparisons show the palette with nothing typed, which has no Help group.
- Hold your first push until CI run 52810316103 (part 2's head commit) has ended: it is the first run that has the tests of parts 1 and 2. Work on meanwhile, and wait with `gh run watch 52810316103 --exit-status > /dev/null` in the background. Mend what failed there in a commit of its own. `performance` may fail on AI-03.4 alone, which #1438 mends.
- The changelog line stays, but the pull request itself waits: it merges only after #1437, which waits for 0.5.0. Mark it ready all the same once its checks have passed.
- `feat/proposals-panel` (#1431) changes `en.ts` too: keep your lines together in `commandPalette`.
- Begin with the check runs of `0adb353d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/docs-search/load-user-docs.ts` and its test (new), `apps/web/src/lib/features/canvas-ui/command-palette.svelte`, `apps/web/src/lib/i18n/en.ts`, `apps/web/tests/e2e/command-palette-docs.spec.ts` and `apps/web/tests/server/command-palette-docs.spec.ts` (new), `CHANGELOG.md`.

1. **`loadUserDocs()`** loads the file once for the page and keeps it; after a failure the next opening asks again (D4).
2. **The Help group**, below all others: title, or title and heading, with the piece of text under it in one line that is cut at the end. A screen reader hears title, heading and text as the option's name.
3. **Enter and a click** open the page at its heading in a new tab; the diagram, its selection and undo stay as they were.
4. **The tests on both builds**: type, see the group last, open, compare the address; list all requests from the first letter on (one, to the app's own address, without what was typed); go offline and search again; the file fails once and works at the next opening.
5. **axe** in both themes with a Help group shown, and the keyboard down to its last entry.
6. **In Handoff**, criterion by criterion, which test proves it. One line in the changelog.

## Steps

1. `git pull` on `feat/docs-in-the-palette`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- NV-12.2, NV-12.3 and NV-12.4 have Playwright tests that name them, on both builds.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The design preview and the real editor show the same group.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
