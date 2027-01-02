# Part 5: Docs of the editor

## Goal

Somebody who works with the app in the browser finds everything it does.

## Read first

1. This plan's README and part 4's Handoff.
2. WS-03.4 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. Part 4's Handoff, the gaps for this part.
4. The pages it names.
5. The files the Code section names.

## Known facts

- The app is the source, not the plan: the texts in `apps/web/src/lib/i18n/`, the ticked criteria and `CHANGELOG.md`; look into the code when they disagree. Try each step you describe by reading the code that does it, since no browser test runs on the laptop.
- Plain English for people who design databases, short sentences, no internal names, no criterion IDs, no other diagram product. Say where something works when it is not everywhere: Browser, Self-Hosted, Chrome and Edge (the owner's names of the two editions, 2026-12-30).
- One subject has one page, other pages link to it with relative links, every page is in its folder's `meta.json`, and a page keeps its address: Help, the palette (NV-12) and the landing page link to some.
- The palette's search reads these pages (`apps/web/src/lib/features/docs-search/find-docs.test.ts`): ten questions each have a page that has to come first. A new page or title can move them. The file has a size budget of its own.
- Likely gaps by the tasks since the third beta: merging a file that changed elsewhere, the lock and the read-only view, images and an HTML file that hold the diagram, the installed app and working offline, finding docs in the palette, the tour, Take to your AI, links that hold changes.
- What part 5 of `offline-app` found out about `.dbts.json` files opened from the system decides what may be promised there.
- **Commit, and do not push**, and do not wait for CI: run 53106711026 (Windows and macOS) is open. Look at it once right before you end, mend what has failed, and leave the rest to the next part.
- What is true only once 1.0.0 is out is worded so that it is right before and after the release. Where that is not possible, leave the page as it is and name it in Handoff under "Only with the release".
- The offline app's tests of deleting old versions' files failed in CI and are being mended; what the docs say about it (Reload, open tabs go on with their own code) stays true.

## Code

Files: `docs/wiki/index.md`, `getting-started.md`, `docs/wiki/editor/`, `docs/wiki/sharing/snapshot-links.md`, `docs/wiki/reference/`, their `meta.json`, `docs/wiki-coverage.json`.

1. **Each gap** of this part closed, a new page only for a subject that has none.
2. **Each page** of the folder read once against the app: words of buttons, menus and shortcuts, limits and sizes.
3. **The list** brought up to date with each page.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- No entry of this part's files is `missing`.
- Every SQL, DBML and JSON example was read by the real parser once; Handoff says how.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `find-docs.test.ts` still has its ten answers, or Handoff says which changed and why.
- Tick this part in README Status and rewrite README Handoff.
