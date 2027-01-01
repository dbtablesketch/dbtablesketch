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
- Read by the adviser on 2027-01-01 at 15:20, in place of "The next part begins here" in Handoff:
  - Release, run 53106738666 (dry run): all five `release build` jobs passed with their smoke tests, `x86_64-apple-darwin` too (macos-15, job 164458721645: no design preview, `/v1/openapi.json` and `/mcp` answer 409), and so did `release publish`, the Docker jobs and `release verify`. Only `release site` was still queued. The sizes are in the log of `release publish` (job 164471707174): write them in Handoff.
  - CI, run 53106711026: `rust (windows-latest)` (job 164457413676) and `rust (macos-latest)` (job 164457413683) ran all tests and failed in the same single one, `no_log_line_has_a_title_a_message_or_a_reason` in `crates/dbtablesketch-server/tests/proposals_api.rs:511`, "it logs at all". The same test passed on both labels in #1542's run 53111295408 (not checked which system those ran on, D4), and always on Linux, where nextest gives each test a process of its own. So it looks like a race, read in the source of `tracing-core` 0.1.37 and not reproduced: while only one subscriber has ever been registered (`has_just_one`), a log line that is reached first by another test's thread, which has no subscriber, is remembered as never wanted, for every thread. Mend it so that it cannot race: this test in a file of its own, which is a process of its own under `cargo test` too (named like the others, and listed in `scripts/ci/server-tests-on-both-databases.ts`; `scripts/acceptance.ts` must still find its `// AC:` line). Look at the other tests that use `set_default` beside tests that do not (`discussion_mails_waiting.rs`, `email_queue.rs`, `invitation_mails.rs`, `share_id_log.rs`, `router.rs`) and do the same only where the same race is possible.
  - The same run's `performance` (job 164458898176) failed in `pictures-speed.spec.ts`, PF-04.1 with 2,000 tables: one task of 63 ms while the thumbnail was drawn, "unpacking the objects to draw". Nothing here changes the thumbnails. It did not fail in `performance` of fix/steady-zoom on the same day (55 passed). Run it again once if it fails again; if it fails twice, look into it.
  - Two `server e2e` jobs of that run were still running; nothing else had failed.
- The branch was merged with the mended branches after part 6; `dbtablesketch.looked-for-new-version` and PG-09.7 are in. Nothing of the merge has run in CI on this branch.
- A push cancels that run. Push once the mend, the docs and the removal of part 2's condition are written, except for the last run on both systems: for that use `desktop-tests.yml` or the run of a push that still has the condition.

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
