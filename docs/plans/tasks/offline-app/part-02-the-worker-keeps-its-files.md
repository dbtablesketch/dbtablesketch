# Part 2: The worker keeps its files

## Goal

After one visit the start page opens with the server gone.

## Read first

1. This plan's README and part 1's Handoff.
2. PG-18 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The installed app.
4. Part 1's Handoff.
5. The files the Code section names.

## Known facts

- SvelteKit builds `apps/web/src/service-worker/index.ts` to `service-worker.js` beside `index.html` when `files.serviceWorker` leads to a file; a path without a file gives none, which is what the server's build needs. `apps/web/node_modules/@sveltejs/kit/src/exports/vite/build/service-worker.js` is short: read it. The worker is one file, and it may not import `$app/navigation`, `$app/state` or `$app/forms`.
- `$app/manifest` has `immutable` and `assets`, each `{ path }` relative to the base path. The fallback page, the manifest and the icons are written by the adapter later and are in neither: name them in one place that both sides import.
- SvelteKit registers the worker at the page's `load` by itself: `serviceWorker: { register: false }`, and the app registers it at the end of `prefetchAppCode` (`apps/web/src/lib/app-prefetch.ts`). By then the browser's own cache has most files, and the worker's fetches take them from there. `index.html` is fetched with `cache: "no-cache"`.
- A page that was answered with a redirect cannot be served from a cache to a navigation: fetch the address with its slash at the end.
- `apps/web/tsconfig.json` leaves `src/service-worker` out: it gets a `tsconfig.json` of its own that extends `$app/tsconfig/service-worker`, and `typecheck` has to read it.
- The site stands behind Cloudflare, which writes its analytics script into the page: the kept page has it too. Requests to another host are never answered or kept by the worker; without a network that script fails in silence. D5's check looks at files below `_app/immutable/` alone.
- `docs/plans/06-data-model.md` describes what the browser stores. `storage-names.test.ts` lists each name.
- Files in the browser's storage count together with the diagrams, and all go together when the browser clears them: PG-08.8's `persist()` helps both.
- `merge-changes` (#1528) is not in develop yet, so the README's rule on which folders to leave alone holds for this part. In `app-prefetch.ts` add lines only.
- CI has a long queue: while it is open, build the worker. Read the results of part 1's commit once more right before your one push.
- Begin with the check runs of `eb7e428e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/service-worker/index.ts`, `kept-files.ts`, `tsconfig.json` (new), `apps/web/src/lib/features/offline-app/offline-app-names.ts`, `register-offline-app.ts` (new, with tests), `apps/web/src/lib/app-prefetch.ts`, `apps/web/vite.config.ts`, `apps/web/src/lib/storage/storage-names.test.ts`, `apps/web/tests/offline/kept-files.spec.ts`, `offline-start.spec.ts` (new), `docs/plans/06-data-model.md`.

1. **Names** by D3: `appFilesCacheName(basePath, version)` and `isAppFilesCache(basePath, name)`, exact up to the separator.
2. **`install`**: opens the version's cache and puts every file in it: one with a hash that another of its own caches has already is copied from there, the rest is fetched, a few at a time. The page passes D5's check. When anything fails, the cache is deleted and the installation fails.
3. **`fetch`**: only GET, only this origin, only below the base path. A navigation gets the kept page, unless its address is one of the files; a file gets its kept copy from any of the app's own caches, since a hash is in its name; anything else goes to the network untouched.
4. **`registerOfflineApp()`** once the page is idle: static production build, no wish to save data (D7), not in a frame. A refusal is no error for the person.
5. **The page's lock** (D4) is taken in the same module, as early as the app's own code runs without growing the first load; the worker's side comes in part 3.

## Steps

1. `git pull` on `feat/offline-app`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-18.3 has a Playwright test that names it: the caches hold exactly the build's files, and no request of a session with a saved diagram and a GitHub import adds one.
- The start page opens after the server was stopped and the tab closed.
- `firstLoadGzipBytes` did not change by the registration: the number is in Handoff.
- The server build has no `service-worker.js` (a test), and the website registers none.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- What the worker downloads in all, raw and compressed, is in Handoff.
- No test of another run needed a change but for the blocked workers.
- Tick this part in README Status and rewrite README Handoff.
