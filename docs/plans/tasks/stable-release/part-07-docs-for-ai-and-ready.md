# Part 7: Docs for AI, the whole, and ready

## Goal

The docs cover every feature, a test proves it, and 1.0.0 can be prepared.

## Read first

1. This plan's README and part 6's Handoff.
2. WS-03.4 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
4. `docs/plans/08-releases.md`, Before 1.0.0.
5. Part 6's Handoff.
6. The files the Code section names.

## Known facts

- The app is the source, not the plan: the texts in `apps/web/src/lib/i18n/`, the ticked criteria and `CHANGELOG.md`; look into the code when they disagree. Try each step you describe by reading the code that does it, since no browser test runs on the laptop.
- Plain English for people who design databases, short sentences, no internal names, no criterion IDs, no other diagram product. Say where something works when it is not everywhere: Browser, Self-Hosted, Chrome and Edge (the owner's names of the two editions, 2026-12-30).
- One subject has one page, other pages link to it with relative links, every page is in its folder's `meta.json`, and a page keeps its address: Help, the palette (NV-12) and the landing page link to some.
- The palette's search reads these pages (`apps/web/src/lib/features/docs-search/find-docs.test.ts`): ten questions each have a page that has to come first. A new page or title can move them. The file has a size budget of its own.
- The website makes `/api/`, `/mcp/` and `/agents.md` by itself from the release's files: the docs say what they are for and link to them, and do not list routes or tools.
- What the assistant sends to a provider and what it leaves out has to be right word by word: take it from the consent's text and the code.
- `README.md` gets a line for the API once a release has it. The landing page's `mergedAfter(...)` marks turn by themselves when the release is out.
- The README, the docs and the pages ask for bug reports, requests, questions and security reports, and say nothing about pull requests from outside (owner, 2026-12-30).
- `CHANGELOG.md` for 1.0.0 is what `[Unreleased]` has by then; Prepare release writes its heading. Read it once as somebody who used the last beta.

## Code

Files: `docs/wiki/` (the pages for AI and programs), `docs/wiki-coverage.json`, `scripts/wiki-coverage.ts`, `README.md`, `CHANGELOG.md`, `.github/workflows/ci.yml` (part 2's condition for this branch), `docs/plans/08-releases.md`.

1. **The last gaps** closed, and `"missing"` taken out of the check: it fails on one from now on.
2. **All pages in one go**: links, words for one thing that differ between pages, sentences about betas that are not true for a stable release.
3. **README and changelog** as the facts say.
4. **Part 2's condition** taken out of `ci.yml` and its test, and `.github/workflows/desktop-tests.yml` deleted, after a last run on both systems.
5. **The description** of the pull request, every check read, `gh pr ready`.
6. **In Handoff**, for the adviser: the steps to 1.0.0 from `08-releases.md` with everything that is left, and what only a person can look at.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- WS-03.4 has a test that names it and passes without a `missing`.
- Each of DR-08.4 to DR-08.6 has a passing test, listed in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No page says "soon", "planned" or "beta" where the stable release is meant.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
