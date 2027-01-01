# Part 5: Deep links, robots, the live check, and ready

## Goal

The first stable release needs no change by hand.

## Read first

1. This plan's README and part 4's Handoff.
2. WS-04.4, WS-01.3 and WS-10.1 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. The Handoffs of parts 1 to 4 (`git log -p docs/plans/archive/stable-and-beta-site/README.md`).
4. The files the Code section names.

## Known facts

- `website/public/app-redirect.js` knows `/next/app/` already; Pages serves the root's `404.html` alone, so `/next/404.html` is never seen. `serve-pages-site.ts` has to do the same.
- The sitemap is `website/app/sitemap.ts` with `website/lib/sitemap-pages.ts`, which names the reference pages too.
- `noindex` is a meta element here: Pages sends no header of ours, and a `robots.txt` counts only at the root of the host, which is not ours.
- `website/tests/e2e/site-crawl.ts` walks the links of the built site; the job `website live` runs the same tests on the deployed one.
- The workflow starts on a push to `develop`, by hand, and by `release.yml` once a release has its files (WS-07.6): a stable release then builds the root again. The `github-pages` environment lets `develop` deploy, which is enough.
- The two texts that say what a channel publishes are `docs/plans/08-releases.md` and `docs/plans/07-site.md`. `docs/wiki/` stays; the changelog says nothing before there is a stable release, unless a person can notice something today.
- The changelog: say only what a person can notice today, which may be nothing before the first stable tag. Part 4 asked for a decision: no line, unless Help's address changed for somebody.
- #1422 is about to merge. Merge `origin/develop` before your push when it is in. This last part waits for every check of its head commit.
- Begin with the check runs of `54f31567`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `website/app/sitemap.ts`, `website/app/layout.tsx`, `website/lib/llms/`, `website/tests/e2e/site-crawl.ts`, `website/tests/e2e/versioned-site.spec.ts`, `scripts/ci/website-workflow.test.ts`, `docs/plans/07-site.md`, `docs/plans/08-releases.md`.

1. **Reload** a deep link with a `#` part in both apps.
2. **Sitemap and `/llms.txt`** of the root name stable pages alone, and `/next/` has `noindex` on each page and no sitemap.
3. **The crawl** over both, with no link from the root into `/next/` but the switch.
4. **The live job** tests `/next/` once it exists, and passes without it.
5. **In Handoff**, criterion by criterion, which test proves it.

## Steps

1. `git pull` on `feat/stable-and-beta-site`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- WS-04.4 has tests that name it.
- Every criterion of Base has a test that names it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The pull request says that the live site is unchanged until the first stable tag.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
