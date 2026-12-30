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
