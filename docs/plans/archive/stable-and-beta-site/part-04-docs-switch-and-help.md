# Part 4: From one to the other, and from the app

## Goal

A person stays in the version they are in until they choose the other.

## Read first

1. This plan's README and part 3's Handoff.
2. WS-04.3 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`), EX-14.3 in `docs/plans/acceptance/03-import-export.md`, NV-12.3 in `docs/plans/acceptance/01-canvas-editor.md`.
3. The files the Code section names.

## Known facts

- `docsUrl` in `apps/web/src/lib/app-info.ts` is one fixed address, used by About, the command and the design preview. In static mode it follows from the app's own base path; on a server from version and channel by EX-14.3's rule: `/docs/` for a stable release and every beta up to 1.0.0, `/next/docs/` for the betas after it.
- `docs-in-the-palette` and `files-with-the-diagram` need the same rule for the address of the site: make it one function of version, channel and mode, with a test on version numbers.
- The search index is a static file for each build (`website/app/api/search`): look that its address has the build's base path.
- The switch needs to know which pages the other site has: write the list of addresses into each build, since a request that may answer 404 tells it too late.
- Write the time of `website build` from part 3's run into Handoff (before: 7 to 8 minutes; at most 4 more).
- #1422 (steadied tests, AI-03.4 among them) merges soon: merge `origin/develop` before your last push when it is in.
- Begin with the check runs of `4560f5c9`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/site-address.ts` and its test (new), `apps/web/src/lib/app-info.ts`, `website/components/docs-version-switch.tsx` (new), `website/app/docs/layout.tsx`, `website/tests/e2e/versioned-docs.spec.ts` (new).

1. **`siteAddressFor(...)`** and `docsUrl` from it.
2. **The switch** at the top of the docs' sidebar, by keyboard, only where both sites exist; it keeps the page and its heading, or goes to the first page.
3. **Search**: a word that only `/next/` has is found there and not at the root.

## Steps

1. `git pull` on `feat/stable-and-beta-site`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- WS-04.3 has tests that name it, with a page that only one site has.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Without a stable tag there is no switch and no word of one.
- Tick this part in README Status and rewrite README Handoff.
