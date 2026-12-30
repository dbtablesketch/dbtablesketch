# Part 5: Linked when they are there, and ready

## Goal

Who reads the site, person or agent, finds the pages when they exist and no trace of them before.

## Read first

1. This plan's README and part 4's Handoff.
2. WS-08.3 and WS-08.7 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`), AL-02 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The Handoffs of parts 1 to 4 (`git log -p docs/plans/tasks/mcp-setup-and-reference/README.md`).
4. The files the Code section names.

## Known facts

- `website/scripts/build-fixture-sites.ts` builds the site with several releases: each build costs CI time, so add as few as prove it (neither, one, both).
- `website/lib/agents/agents-text.ts` and `website/lib/llms/llms-text.ts` make the two files; `/agents.md` has at most 10,000 characters.
- The search of the docs says "API" at other things too: AL-02.2's "no mention" is about `/agents.md`.
- The changelog says what a person can do on their server (Connect an agent) and that the site has the pages from the next release on. `docs/wiki/` stays.

## Code

Files: `website/lib/layout.shared.tsx`, the sitemap, `website/lib/agents/`, `website/lib/llms/`, `website/scripts/build-fixture-sites.ts`, `website/tests/e2e/reference-pages.spec.ts` (new), `docs/plans/07-site.md`, `CHANGELOG.md`.

1. **Each place** that may link a page asks one function whether it is there.
2. **Headings** with links that can be shared, the link check over both pages, axe in both themes.
3. **`/agents.md`** with its two parts, or without.
4. **The docs** as it was built, and in Handoff, criterion by criterion, which test proves it.

## Steps

1. `git pull` on `feat/mcp-setup-and-reference`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The live site is unchanged until a release has the files: say in the pull request when they show.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
