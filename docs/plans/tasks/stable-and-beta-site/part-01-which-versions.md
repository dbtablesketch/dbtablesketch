# Part 1: Which versions the site has

## Goal

The build knows from the tags alone what goes where.

## Read first

1. This plan's README.
2. WS-04 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The site.
4. `docs/plans/07-site.md`, Versioned builds and Deploys.
5. The files the Code section names.

## Known facts

- `scripts/build-pages-site.ts` builds the website, then the app into `<base>/app/`; `buildPagesSite` was written to be called once for each version, and `pagesBuildSteps` is the tested part.
- `scripts/version.ts` and `scripts/release/` read and compare versions already: use their function. `v1.0.0-beta.2` is a beta, and `v1.10.0` is newer than `v1.9.0`.
- `.github/workflows/website.yml` checks out without history in the job `website build`: tags need `fetch-depth: 0` or a fetch of the tags.
- What the website reads outside of its own folder: `docs/wiki/` (`website/scripts/sync-docs.ts`), the changelog and the patch contract. Find the rest with `git grep -nE '\.\./\.\.|repositoryRoot' website/scripts website/lib website/app`.
- Since #1420 the build also reads the shown release's `openapi-v1.json` and `mcp-tools.json` (`website/scripts/fetch-shown-release.ts`, `website/lib/reference/`), and `remove-reference-pages.ts` takes a page without its file away. `website/lib/reference/reference-pages.ts` alone says which reference pages a build has: `/next/` has none (D4).
- A stable tag's own docs may use a component that today's website has no more: the build then fails, which is right; a unit test over the components that `docs/wiki/` uses says so before.

## Code

Files: `scripts/site-versions.ts` and its test (new), `scripts/build-pages-site.ts` and its test, `website/scripts/sync-docs.ts`, the readers of the changelog and the contract, `docs/plans/07-site.md`.

1. **`siteVersionsFrom(tags)`** gives `[{ path: "", channel, gitReference }, { path: "/next", ... }]`: no stable tag gives one build from the checkout with today's channel; a stable one gives two.
2. **`SITE_CONTENT_ROOT`** names the checkout that content is read from; unset it is this one.
3. **`buildPagesSite`** takes a list of versions and puts each in its folder. `website/out` is written by every build, so each is moved away before the next.
4. **`07-site.md`** says what D2 decided.

## Steps

1. `git pull` on `feat/stable-and-beta-site`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- WS-04.1 has unit tests that name it for no tag, betas only, one stable, and a stable with a newer beta.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Without a stable tag the steps are the ones of today: the test that is there is unchanged.
- Tick this part in README Status and rewrite README Handoff.
