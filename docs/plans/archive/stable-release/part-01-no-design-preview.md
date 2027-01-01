# Part 1: No design preview in what is published

## Goal

`/d/online-shop` is an unknown diagram for everybody but a developer.

## Read first

1. This plan's README.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. `docs/plans/08-releases.md`, Before 1.0.0.
4. `scripts/design-preview-flag.ts` and its test.
5. The files the Code section names.

## Known facts

- `hasDesignPreview()` in `apps/web/vite.config.ts` is true but for the stable channel and for `PUBLIC_DESIGN_PREVIEW=false`. On 2026-12-31 only `vite.config.ts`, `playwright.config.ts` and `design-preview-flag.ts` name the setting: neither `website.yml`, `release.yml` nor the `Dockerfile` does.
- Many tests open the preview: every `design-parity*.spec.ts`, the `*-preview.spec.ts` files in `apps/web/tests/e2e/` and `apps/web/tests/server/`, and tests that take `/d/online-shop` as an easy diagram. `grep -rln "online-shop\|design-preview" apps/web/tests website/tests` lists them.
- `server e2e build` packs one build for five jobs. A second build for the tests without the preview costs about three minutes; look which tests need which.
- The start page's template is called Online shop too (`online-shop`), and stays.
- The build of a tag for the site (`scripts/build-tagged-app.ts`) runs the tag's own code: a tag before this part has the preview only when its channel is not `stable`, and the only tags the site builds are stable ones.
- Budgets in `performance-budgets.json` were measured with the preview. The numbers without it go into Handoff; the budgets stay with the build that the job measures, so say which that is.

## Code

Files: `apps/web/vite.config.ts`, `scripts/design-preview-flag.ts` with its test, the Playwright configs of the app, `.github/workflows/ci.yml`, `apps/web/tests/e2e/no-design-preview.spec.ts` and one beside the server's tests (new), `website/tests/e2e/both-versions.spec.ts`, `docs/plans/11-ui-architecture.md`, `docs/plans/08-releases.md`.

1. **The setting** by D2, with the table of builds in `design-preview-flag.ts` turned round.
2. **The tests' builds** by D3.
3. **The published ones**: the site's `/app/` and `/next/app/`, the image and the files have no trace, checked on what the workflows build and not on a build made for the check.
4. **`/d/online-shop`** says what an unknown diagram says, in static mode and on a server, `/draw` included; `/design-preview/...` is a page that does not exist.
5. **The docs** name neither: a test over `docs/wiki/` and `/llms.txt`.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DR-08.6 has tests that name it for the site, the binary and the image.
- `bun run dev` still has the preview (a test of the setting).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No parity test was lost: their number before and after is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
