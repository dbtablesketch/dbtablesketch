# Part 3: Two sites in one folder

## Goal

What only `develop` has is at `/next/` and nowhere else.

## Read first

1. This plan's README and part 2's Handoff.
2. WS-04.1 and WS-04.2 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. `docs/plans/07-site.md`, Versioned builds and Deploys.
4. The files the Code section names.

## Known facts

- `website/scripts/build-fixture-sites.ts` builds the website alone for fixture releases, each on a port of its own (`website/playwright.config.ts`). Since #1420 it makes four builds, and the job's 107 tests took 3.3 minutes after them (web server timeout 600 seconds). Every build costs CI time: one site with a stable tag and a newer `develop` proves the most; the other three cases are unit tests.
- The fixture repository can be a clone of this one in a temporary folder with a tag of its own, and one more commit that adds a table type and a docs page. Its app needs no second build of the WebAssembly when the crates are equal: hand the built modules over.
- `website/lib/download/shown-release.ts` picks one release for the whole site. The root wants the newest stable one, `/next/` the newest beta: its picker needs the channel.
- `remove-download-page.ts` takes the page away when no release is shown, for each build on its own.
- Fumadocs has a banner component; the site's own look and both themes count, and the banner is read by a screen reader once.
- Begin with the check runs of `c60b18bd`: the unit tests of parts 1 and 2 run there for the first time. This handover commit is only local, so that the run goes on. The queue is long (three branches and `develop`): build this part first, look then, fix what failed in a commit of its own, and push once, after the jobs `js`, `e2e` and `website build` of that run have ended.
- `/next/api/` and `/next/mcp/` go away here (D4), and each build shows the release of its channel.
- `repositoryFileLink` of the stable docs links files at the stable tag, not at `blob/develop`: mend it here, with the tag in the setting that names the content.
- The time counts: one more site with two builds of the website and two of the app. Write the minutes of `website build` before and after into Handoff, and when it is more than 4 minutes longer, say what could go.
- Look at the banner in light and dark and at 390 px in the dev server or a local build, which is no test.
- Begin with the check runs of `c60b18bd`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `scripts/fixtures/` or `website/scripts/build-versioned-fixture-site.ts` (new), `website/playwright.config.ts`, `website/components/beta-banner.tsx` (new), `website/lib/download/shown-release.ts`, `website/app/layout.tsx`, `website/tests/e2e/versioned-site.spec.ts` (new).

1. **The fixture**, its site and a Playwright project for it.
2. **The banner** on every page of `/next/`, with a link to the stable page of the same address, or to the root.
3. **The table type** is in the app and the docs of `/next/` alone, and About in each names its own version and channel.
4. **Downloads** by channel. `/next/api/` and `/next/mcp/` do not exist.

## Steps

1. `git pull` on `feat/stable-and-beta-site`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- WS-04.1 and WS-04.2 have Playwright tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The time of the job `website build` before and after stands in Handoff.
- Tick this part in README Status and rewrite README Handoff.
