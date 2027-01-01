# Part 1: One file of the docs

## Goal

Each build of the app carries the docs that belong to it.

## Read first

1. This plan's README.
2. NV-12 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, Docs in the palette.
4. The files the Code section names.

## Known facts

- On 2026-12-30 `docs/wiki/` had 40 pages with 203 KB of Markdown, 66 KB with gzip. The size of the finished file is what the building order wants measured first.
- `.dockerignore` leaves out `docs`, so the image's build has no `docs/wiki/`: let that folder in, and nothing else of `docs`. `scripts/ci/changes.ts` starts neither the `js` nor the `docker` area for a change of `docs/wiki/` alone, since `.md` is in `notJsPatterns`: a new page then meets no test of this task. Give it the `js` area, and look at what that costs in jobs.
- `website/scripts/sync-docs.ts` copies `docs/wiki/` for Fumadocs, whose `baseUrl` is `/docs` (`website/lib/source.ts`). `index.md` is the folder's own address. The site exports with a slash at the end.
- Fumadocs makes heading ids with `github-slugger`, which is installed as a dependency of it (2.0.0) and not of the app; two equal headings on one page get `-1`. Look how the website sets it before relying on that.
- `meta.json` names pages, folders, separators (`---Text---`) and links (`[Changelog](/changelog)`). A page that is in the folder and in no `meta.json` is a mistake the test should find too, and `index` counts as named by the top one.
- A page can have a component tag on a line of its own (`<InstallWithAi />`, one on 2026-12-30): it is no text.
- `apps/web/vite.config.ts` has plugins of its own to copy the pattern from. A JSON file imported with `?url` becomes an asset with a hash, in the dev server too; a generated file is ignored by git and has to exist before Vitest and `svelte-check` run. `scripts/build-tagged-app.ts` (`stable-and-beta-site`) builds an old tag in a worktree of its own, which brings its own docs.
- `scripts/build-tagged-app.ts`, `scripts/build-pages-site.ts` and the fixture project `versioned-site` are in this branch already (D5): the beta's app at `/next/app/` has the docs of its own checkout.
- The laptop has little memory: run one check at a time, and leave the type check of everything to CI when it is short.

## Code

Files: `scripts/user-docs-file.ts` and its test (new), `apps/web/vite.config.ts`, `.gitignore`, `.dockerignore`, `scripts/ci/changes.ts` and its test, `apps/web/src/lib/features/docs-search/user-docs-file.ts` (new, the types and the reader), `website/tests/e2e/docs-addresses.spec.ts` (new).

1. **`readUserDocs(wikiFolder)`** gives `{ pages: [{ address, title, description, sections: [{ heading, slug, text }] }] }`: the text before the first heading is a section without one, and text is what a reader sees, without marks, link addresses and tables' lines. Code blocks stay, since people search for commands.
2. **The build** writes it once for each build, in both modes, and the dev server has it too.
3. **The test on `meta.json`**: both sides equal, and it fails with the name of the page that is missing.
4. **The test on addresses**: on the built site every page and every heading's id of the file is there.
5. **The size**, plain and with gzip, stands in Handoff; `performance-budgets.json` needs no line, since it is no script, but a unit test holds an upper bound with the measured size plus 25%.

## Steps

1. `git pull` on `feat/docs-in-the-palette`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- NV-12.1 has a test that names it.
- The test of addresses is part of the job that builds the site.
- The Docker job builds the image with the file in it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The start page's first load is unchanged: nothing of the file is in a script.
- Tick this part in README Status and rewrite README Handoff.
