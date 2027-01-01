# Part 6: Take it back, and ready

## Goal

A broken worker can be taken back by a release, and everything is ready to merge.

## Read first

1. This plan's README and part 5's Handoff.
2. PG-18 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The installed app.
4. `docs/plans/08-releases.md`, Before 1.0.0.
5. Part 5's Handoff.
6. The files the Code section names.

## Known facts

- A browser that has the worker asks for `service-worker.js` again at the next start, whatever the kept page does: that one address must always have an answer, with the real worker or with the one that removes it. A 404 there removes nothing.
- The removing worker goes to work at once (`skipWaiting`), deletes the app's own caches (D3's names, of every version), and unregisters itself. The page of that start is still the old kept one; the second start comes from the network. That is why the criterion starts twice.
- It is one file without imports of the real worker's code: only the names are shared.
- Tabs of the old version lose the files they had not loaded yet. That is the price of an emergency: say so in `docs/plans/08-releases.md` with the steps to use it.
- `website.yml` builds the app of a tag through `scripts/build-tagged-app.ts`, whose cache key has to know the new setting; the setting comes from a repository variable, so that a release can be built without the worker and without a commit.
- `website/tests/e2e/` runs on the built site and, after a deploy, on the live one. The live test has to allow the worker's own requests, and PG-10.2's sentence about other hosts still holds.
- The rules of the server's landing page row: `website/lib/landing/feature-comparison.ts` has groups `inBoth`, `onServer` and `differs`; this is a feature that only the Browser edition has. Look how the comparison can say that.
- **Commit, and do not push**, in place of every other line about pushing. This branch merges after `merge-changes`, so do not run `gh pr ready` and do not wait for CI: write the pull request's description to `~/prefetch/dbtablesketch/offline-app/body.md`, tick the part as "built, not ready", and say in Handoff what is left for the last look: the run on the whole branch read and mended, the two numbers, the pictures of the two messages, develop merged in, `sync-required-checks.ts`, `gh pr ready`.
- The changelog, the comparison and the description promise nothing about a double click on a file: say that the app can be installed and starts without a network.
- `stable-release` (#1555) part 1 changes `vite.config.ts`, `playwright.config.ts`, `website.yml` and `website/tests/e2e/both-versions.spec.ts` too, and merges after this branch: keep your changes there small.

## Code

Files: `apps/web/src/service-worker/remove-offline-app.ts` (new), `apps/web/vite.config.ts`, `apps/web/src/lib/features/offline-app/register-offline-app.ts`, `scripts/build-tagged-app.ts`, `.github/workflows/website.yml`, `apps/web/tests/offline/take-it-back.spec.ts` (new), `website/tests/e2e/both-versions.spec.ts`, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`, `docs/plans/08-releases.md`, `docs/plans/07-site.md`.

1. **The setting** picks the worker's file in the SvelteKit options and turns the registration off.
2. **The test**: a visit to the real build, a diagram saved, the server switched to the build without it, two starts: no registration, no cache of the app, the diagram there. The same from a worker that answers every request with an error.
3. **The site**: stable and beta side by side have a manifest, a worker and a cache each; the website's pages have none.
4. **Changelog, comparison and plan docs**; `docs/wiki/` stays as it is.
5. **The description** of the pull request, every check read, `gh pr ready`.

## Steps

1. `git pull` on `feat/offline-app`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- PG-18.8 has tests that name it for both halves.
- Each criterion of PG-18 has a passing test, listed in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- What nobody has looked at on a real computer (an installed window, a double click on a file on each system) is in Handoff for the owner, as things to look at and not as a condition.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
