# Part 5: One HTML file

## Goal

One file that is safe to open whatever the diagram has in it.

## Read first

1. This plan's README and part 4's Handoff.
2. EX-14 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, Files that hold the diagram.
4. Part 1's results in Decisions.
5. The files the Code section names.

## Known facts

- `stable-and-beta-site` made `siteAddressFor` (`apps/web/src/lib/site-address.ts`), one function of version, channel and mode with EX-14.3's rule. In static mode it is the app's own address.
- The page is a template of the app, not a build of its own: a script of a few hundred lines at most, whose hash goes into the policy when the file is written. A test makes the hash again and compares.
- The document stands in the file compressed and in base64, where no text of the diagram can end an element. What is drawn as text is the name and the number of tables alone: escape them once, in one function.
- `default-src 'none'`, the script and the style by hash, `base-uri 'none'`, `form-action 'none'`. The policy is the first element of the head.
- The 20 KB are the file without the diagram's own data.
- Work locally: nothing is pushed yet (README, Local only for now), though GitHub has runners again. The pull requests below this branch are tested first. Another session may work on the canvas and the right panel: leave those alone. This part needs no `cargo` command.
- The hash of a script is made of the text between its tags as the browser reads it, where CR LF became LF: write the script with LF alone, also when the file is made on Windows, and let the test read the script back out of the written file before it makes the hash.
- The policy stands in a `<meta>`, so `frame-ancestors`, `sandbox` and reports do nothing there. It must come before the script and the style it is about.
- The document's data stands in an element the browser never runs or draws. Say in Decisions which one, and why the policy lets it stand.
- The diagram's name is also in the file's name and in `<title>`: both go through the one function that escapes, or the one that makes file names (`diagramFileName` and what the other exports use).
- Part 6 adds the way to the app and Save the diagram to `page-script.ts`. The page of this part already says what the file is and names the address as a link, so it is of use before part 6.
- What the measurement of D7 has to answer is part 6's. Nothing of this part relies on it.
- The landing page's row for the HTML file goes in with this part, in `mergedAfter("0.1.0-beta.3", ...)`, and the changelog's line.

## Code

Files: `apps/web/src/lib/features/import-export/diagram-html/write-diagram-html.ts`, `page-script.ts`, their tests (new), `apps/web/src/lib/features/import-export/editor-export-source.ts`, `editor-written-formats.ts`, `apps/web/tests/e2e/export-html-file.spec.ts` (new).

1. **`writeDiagramHtml(document, { appAddress, name, tableCount })`** gives the file: heading, what it is, what to do, the data, the script.
2. **The dialog's line** with the address.
3. **Tests**: the size; no request while exporting; the attack fixture (`</script>`, an image with `onerror`, quotes, in every name and comment) opened from the disk shows letters, runs nothing and asks for nothing; the versions 0.5.0-beta.3, 1.0.0, 1.0.1-beta.1 and static mode give their addresses.

## Steps

1. `git pull` on `feat/files-with-the-diagram`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- EX-14.1, EX-14.3 and EX-14.6 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The file has no text of the diagram outside the escaped name and the data.
- Tick this part in README Status and rewrite README Handoff.
