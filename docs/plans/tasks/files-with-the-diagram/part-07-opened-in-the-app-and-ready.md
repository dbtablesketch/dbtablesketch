# Part 7: Opened in the app, and ready

## Goal

Each of these files opens on every way that a diagram file does.

## Read first

1. This plan's README and part 6's Handoff.
2. EX-13 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. EX-14 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- Part 4's registry takes the HTML file as its second entry. The file is read as text: the data stands in one element with a known id, looked for as the SVG's is.
- `.dbts.html` files above 64,000 characters of link are the ones a person will open this way, so the test uses the large fixture.
- The landing page's comparison gets a row for both (`website/lib/landing/feature-comparison.ts`, `inBoth`, wrapped in `mergedAfter`), and the changelog a line for each; `docs/wiki/` stays as it is.
- The import's bound of 10 MB holds in the Import dialog also for what was unpacked.
- Work locally: do not push. The adviser pushes the branch after it has read the part, and opens the pull request later: this part ends without `gh pr ready`. Write the description to `~/prefetch/dbtablesketch/files-with-the-diagram/body.md`, and list in Handoff, by file, every test of the plan that has not run.
- The pages of files that are exported from now on say that Open file takes the `.dbts.html`. That has to hold for a file of any size up to the bound of EX-13.5, so test it with one that is too large for a link.
- Only the text between the two marks is looked at. Read the file as text with a bound on its size before a byte is read, as D13 does for images, and write into Decisions where the number comes from.
- Another program may have written the file again (other quotes, other spaces in the tag, CR LF): find the element by its attribute, and take white space out of the data.
- `fix/presentation-cursors`, `profile-photo` and others change `diagram-editor.svelte` too: keep what you add there small.
- This part needs no `cargo` command.

## Code

Files: the registry of part 4, `apps/web/src/lib/features/import-export/diagram-html/read-diagram-html.ts` and its test (new), `apps/web/tests/e2e/open-html-file-in-the-app.spec.ts`, `apps/web/tests/server/open-html-file.spec.ts` (new), `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`.

1. **Open and drop** take the file on both builds; another HTML file says "This file holds no diagram."
2. **What Open says it takes**, in the picker, the messages and the start page.
3. **axe** on the dialog with the option and the format in both themes, and on the HTML page itself; the option with the keyboard.
4. **In Handoff**, criterion by criterion, which test proves it.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- EX-14.5 has tests that name it on both builds.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The design preview and the editor show the same dialog.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
