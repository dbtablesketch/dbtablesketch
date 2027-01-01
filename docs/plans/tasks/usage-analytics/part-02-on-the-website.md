# Part 2: On the website

## Goal

The website asks once and counts its pages.

## Read first

1. This plan's README and part 1's Handoff.
2. Part 1's Handoff.
3. `website/app/layout.tsx`, `website/components/beta-banner.tsx`, `website/components/site-footer.tsx`, `website/lib/site-channel.ts`.
4. `website/tests/e2e/landing-page.spec.ts`, WS-02.2.
5. `.github/workflows/website.yml`, where `PUBLIC_ORIGIN_TRIAL_TOKEN` is passed on, `scripts/build-pages-site.ts` and `scripts/build-tagged-app.ts`.
6. The files the Code section names.

## Known facts

- Only a deploy gets the IDs, as the origin trial's token does: `needs.changes.outputs.is_deploy == 'true' && vars.GOOGLE_TAG_MANAGER_ID || ''`.
- The tagged app's cache key already has its settings in it (`appBuildEnvironment`); the IDs have to be in it too, or a changed ID never reaches the stable app.
- After a deploy the same tests run on the live site with `SITE_URL`, where the bar will be there once the IDs are set: the other tests must not meet it. `answeredInBothApps` in `first-visit-in-both-apps.ts` is how the app's first question is answered for them.
- Lighthouse runs on the landing page with a budget of 90 (WS-10.3).
- From the adviser, 2027-01-01 at 20:50:
  - `feat/own-domain` at `4d22f864` is merged in. It builds and tests the site at the root of its domain, so `basePath` in the tests is empty: a pattern with `${basePath}/something/` then also matches plain words of a page. Look for real links, as `linkTo` in `website/tests/e2e/reference-links.ts` does.
  - Commit as you go and push once, at the end of the part. The two IDs are in the repository's variables as `not-set`, and the owner may fill them in at any moment: a deploy must be right with either.
  - The owner also has Cloudflare Web Analytics on the old address, without cookies. It may come to the new one as a small script with a token (not decided, no token yet): the page `/privacy/` says only what the site has when it is built, so leave it out.
  - Nobody has read CI on `6ab723b3`: type checks and the `js` job's size first.

## Code

Files: new `website/components/usage-question.tsx`, new `website/app/privacy/page.tsx`, `website/app/layout.tsx`, `website/components/site-footer.tsx`, `website/lib/sitemap-pages.ts`, `website/tests/e2e/landing-page.spec.ts`, new `website/tests/e2e/usage-question.spec.ts`, `website/tests/e2e/first-visit-in-both-apps.ts`, `.github/workflows/website.yml`, `scripts/build-pages-site.ts`, `scripts/build-tagged-app.ts` with their tests.

1. **The IDs** go from the workflow to both builds (`NEXT_PUBLIC_...` and `PUBLIC_...`), and a value of another form becomes none.
2. **The bar**: one sentence, Accept, No thanks and a link to the page about it, at the bottom, not over the page's content on a phone, no animation under reduced motion.
3. **Pages** are counted by `countPage` on load and on a change of page inside the site.
4. **The page** `/privacy/`: what is counted, by whom, the cookies, what is never sent, that Self-Hosted has nothing of it, and the button that changes the choice. The footer links to it.
5. **Tests** with made-up IDs in a fixture build and a stand-in for Google's script (`page.route`): nothing is asked before Accept; after it one script and no value outside the lists; No thanks stays; the choice taken back deletes the cookies; Global Privacy Control is not asked; the normal build has no bar.

## Steps

1. `git pull` on `feat/usage-analytics`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The tests name WS-11.1 to WS-11.4, WS-11.6 and WS-02.2 and pass in CI.
- A pull request's build of the site has no bar.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
