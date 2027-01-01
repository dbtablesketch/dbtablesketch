# Part 6: Docs of the server

## Goal

Somebody who hosts the server, and everybody on it, finds what they need.

## Read first

1. This plan's README and part 5's Handoff.
2. WS-03.4 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. Part 5's Handoff.
4. Part 2's Handoff, for the three systems.
5. The files the Code section names.

## Known facts

- The app is the source, not the plan: the texts in `apps/web/src/lib/i18n/`, the ticked criteria and `CHANGELOG.md`; look into the code when they disagree. Try each step you describe by reading the code that does it, since no browser test runs on the laptop.
- Plain English for people who design databases, short sentences, no internal names, no criterion IDs, no other diagram product. Say where something works when it is not everywhere: Browser, Self-Hosted, Chrome and Edge (the owner's names of the two editions, 2026-12-30).
- One subject has one page, other pages link to it with relative links, every page is in its folder's `meta.json`, and a page keeps its address: Help, the palette (NV-12) and the landing page link to some.
- The palette's search reads these pages (`apps/web/src/lib/features/docs-search/find-docs.test.ts`): ten questions each have a page that has to come first. A new page or title can move them. The file has a size budget of its own.
- `docs/wiki/self-hosting/binaries.md` went with a beta, since no beta had files: it comes back for 1.0.0 with all three systems, as `git log --diff-filter=D -- docs/wiki/self-hosting/binaries.md` has it, with what part 2 found out about macOS. The website shows files by itself when the release has them.
- The Docker tags: before 1.0.0 `beta`, from then on `latest`. The commands of `backup-and-upgrade.md` are run by a test (`scripts/ci/backup-page.ts`), so it has to understand what is written there.
- Likely gaps: threads pinned on the canvas, the lock, a person's own AI key, the assistant's settings, API tokens and the switch `api_open`, proposals, and what an upgrade from a beta does.
- `docs/wiki/self-hosting/configuration.md` lists every variable: compare it with the code that reads them.
- Do not push: run 53106711026 is still open and a push cancels it. Commit, and the adviser pushes once it is read. Look once at its jobs `rust (windows-latest)` and `rust (macos-latest)` at the start; do not wait for them.

## Code

Files: `docs/wiki/self-hosting/`, `docs/wiki/working-together/`, `docs/wiki/sharing/`, their `meta.json`, `docs/wiki-coverage.json`, `.github/SECURITY.md` for the supported versions.

1. **Each gap** of this part closed.
2. **From a beta to 1.0.0**: one section on what to do, with a backup first.
3. **Each page** of these folders read once against the server's code and the app.
4. **The list** brought up to date with each page.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- No entry of this part's files is `missing`.
- The backup page's test passes in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each configuration variable is in the page, with its default as the code has it.
- Tick this part in README Status and rewrite README Handoff.
