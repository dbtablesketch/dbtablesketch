# Part 3: In the app

## Goal

The app in the browser counts which parts are used, and nothing of anybody's diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. Part 2's Handoff.
3. `apps/web/src/routes/+layout.svelte`, `apps/web/src/lib/features/offline-app/load-offline-app.ts` (how code stays out of a server's build).
4. `apps/web/src/lib/features/settings/` (Preferences), and where a diagram is created, imported, exported, saved and the tour begins and ends.
5. The files the Code section names.

## Known facts

- The title of the editor's page is the diagram's name, and its address has the diagram's id. Neither may leave the page.
- An address may hold a whole schema after `#` (`#ddl=`, `#dbml=`, `#patch=`).
- The design preview is the owner's reference: a new line in Preferences is added there too, by the shared component (CV-19). The bar is not in the preview's comparisons.
- Many Playwright tests open the app; the builds of the tests have no IDs, so they never meet the bar.
- The installed app works without a network: a container that cannot load breaks nothing and says nothing.
- From the adviser, 2027-01-01 at 21:00:
  - The stable site and the beta under `/next/` are told apart: hand over one more value with each page and each action, `site_version`, which is `stable` or `beta` from the build's channel and nothing else. Add it to the package, to the website and to the app, with a decision. `/privacy/` needs no change for it.
  - Somebody has to see the question before it is published: let the tests of the website and of the app each keep a picture of it, at 360 px and on a desktop, in light and dark, in the test results, and name the artifact in Handoff. A test's result is kept for one day, and only after a failure today: where that is so, write the pictures to the job's artifact in any case.
  - Part 2 is pushed as `f35dec71`: read its checks first (type checks, the `js` job's size, `website build`) and mend them in this part. Commit as you go and push once, at the end.
  - Parts 2 and 3 go into develop together, so `/privacy/` is right when it is published.

## Code

Files: new `apps/web/src/lib/features/usage-analytics/` (`load-usage-analytics.ts`, `usage-question.svelte`, `usage-pages.ts`), `apps/web/src/routes/+layout.svelte`, the Preferences dialog, one call in each place that does an action, `apps/web/vite.config.ts` and `app.d.ts` for the build's constant, `scripts/bundle-size.ts` only if it has to know the new files, new `apps/web/tests/e2e/usage-analytics.spec.ts` with a build of its own if the constant needs one.

1. **The constant**: a build without both IDs, and every build for a server, has none of the code (as `__HAS_OFFLINE_APP__`).
2. **Pages**: a table from the app's routes to the names of part 1; a route that is not in it is not counted. A test goes through all routes, so a new one has to be decided on.
3. **Actions**: one call where the action has succeeded, with its kind from the fixed list.
4. **The bar**: not over the canvas's controls, the status bar or a dialog, and not in an embed, a snapshot or the tour. It waits while the first-visit question is open.
5. **The test that matters most**: a diagram whose name, tables, comments and notes are made-up words is created, imported, renamed, saved and exported, and opened by a `#ddl=` link. Everything in `dataLayer` and every request is searched for those words and for the diagram's id.

## Steps

1. `git pull` on `feat/usage-analytics`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The tests name WS-11.1 to WS-11.4 and pass in CI.
- The first load has not grown by more than a few hundred bytes, with the numbers in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
