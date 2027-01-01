# Part 1: Manifest, and a site to test with

## Goal

The browser says that the app can be installed, and the next parts have a site whose version and network they control.

## Read first

1. This plan's README.
2. PG-18 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The installed app.
4. `apps/web/vite.config.ts` and `scripts/build-tagged-app.ts`.
5. The files the Code section names.

## Known facts

- `staticFilesAdapter` in `apps/web/vite.config.ts` changes the built page after the adapter wrote it (the origin trial's token, `withRobotsOfSite`): the manifest's link and its files are written there too, for static mode alone. A file in `apps/web/static/` would be in the server's build as well.
- The base path is `/dbtablesketch/app` or `/dbtablesketch/next/app`; `isBetaSiteApp` in `apps/web/src/lib/storage/storage-names.ts` tells them apart. A build at the root of a server of one's own has an empty path.
- `Page.getInstallabilityErrors` of the DevTools protocol answers `in-incognito` in Playwright's usual contexts: use `chromium.launchPersistentContext` with a folder of the test's own (verify). Chrome asks for no worker to install an app any more, so this holds before part 2.
- SvelteKit names a version by the time of the build (`version.name`, `apps/web/node_modules/@sveltejs/kit/src/core/config/options.js`). `buildSourceValues()` has commit and tag; both are empty without git, so fall back to the app's version.
- SvelteKit asks for `_app/version.json` by itself when a page is shown again. Nothing in the app uses the answer but a page that failed to load, which it then loads anew.
- Playwright runs on Node, so the test's server is written for it. It has to answer `/app/d/<id>` as GitHub Pages does without a worker: `website/scripts/serve-pages-site.ts` shows how.
- Two builds of the same commit need different file names, else no test can tell their code apart: `PUBLIC_APP_COMMIT` differs in the chunk of `app-info.ts`, and a chunk's hash changes with the names it imports. Look whether the chunk with the PDF writer changes too (part 3 needs that); if not, a constant of the test's build goes into it.
- The wasm modules come from the CI job `wasm` as an artifact, as in the job `e2e`. The Release and Docker workflows build the app too: neither may get slower.

## Code

Files: `apps/web/src/lib/web-app-manifest.ts` (new, with its test), `apps/web/web-app-icons/` (new), `apps/web/vite.config.ts`, `apps/web/tests/offline/` (new: `versioned-app-server.ts`, `offline-app-test.ts`, `manifest.spec.ts`), `apps/web/playwright.offline.config.ts` (new), the other four Playwright configs of the app and `website/playwright.config.ts`, `apps/web/package.json`, `.github/workflows/ci.yml`, `scripts/ci/workflow-gates.test.ts`, `scripts/acceptance.ts` when it lists reports.

1. **`webAppManifest(basePath)`**: `id`, `start_url` and `scope` are the base path with a slash, `name` and `short_name` "DBTableSketch" or "DBTableSketch Beta", `display: "standalone"`, a description, both colors from the design tokens, icons of 192 and 512 pixels and one of 512 with `purpose: "maskable"`.
2. **The icons** are PNG files drawn once from `static/favicon.svg` by a small script that stays in the repository; the maskable one has its safe margin.
3. **`withManifestLink(pageHtml, basePath)`** beside `withRobotsOfSite`, and the copy of manifest and icons, only when `appMode` is `static`.
4. **`version.name`** in the SvelteKit options from commit and tag.
5. **`VersionedAppServer`**: `start(buildFolder)`, `switchTo(buildFolder)`, `failFile(pattern)`, `stop()`, and the list of the requests it got. Each test has a server of its own on a free port.
6. **The CI job `offline app`** builds the app twice, into two folders, and runs the new config with its JUnit report. Every other config gets `serviceWorkers: "block"`.

## Steps

1. `git pull` on `feat/offline-app`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-18.1 has a Playwright test that names it for the manifest, its icons and no installability error, and unit tests for both names and paths.
- A test of the server build and one of the website find no manifest link.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `docker-image-size` and the bundle budgets are unchanged.
- Handoff tells the adviser that `sync-required-checks.ts` has to run for the new job once its checks have passed.
- Tick this part in README Status and rewrite README Handoff.
