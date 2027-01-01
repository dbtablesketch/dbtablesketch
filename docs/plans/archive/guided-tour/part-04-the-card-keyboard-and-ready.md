# Part 4: The card, the keyboard, and ready

## Goal

Somebody new finds the tour, and everybody can take it.

## Read first

1. This plan's README and part 3's Handoff.
2. NV-10 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. TP-01 and DM-01.4 (`grep -rn` in `docs/plans/acceptance/`).
4. Part 3's Handoff.
5. The files the Code section names.

## Known facts

- The start pages: `apps/web/src/lib/features/diagrams/browser-diagram-list.svelte` in static mode, `apps/web/src/lib/features/dashboard/dashboard-start-page.svelte` with `dashboard-first-use.svelte` on a server, and `/draw` on a server, which is the first one again. "No diagram" is known only after the list was loaded: the card must not flash up before.
- On a server the list of one place can be empty while the person has diagrams elsewhere (teams, shared with them, a folder): the card is for somebody who has none at all. Look what the dashboard knows without another request.
- "A browser that has diagrams never gets it": once a diagram was seen, the answer is kept as if No thanks had been pressed, so deleting the last diagram does not bring the card.
- The key goes through `storageName` and into the list of `storage-names.test.ts`; on a server it has the account's id (`apps/web/src/lib/features/assistant/assistant-consent.ts` is the pattern).
- The first load of the start page has a budget (`firstLoadGzipBytes`, PF-03.1) with little room: the card's words and buttons are small, the tour's code comes with `/tour` alone. A test looks for a mark of the tour in the files that the editor and the start page load.
- The focus goes to the bubble's title with each step, which is read out as "3 of 9" with its title and text. After the end it goes to the end's title. The editor behind stays reachable by F6, and Tab does not leave the bubble by surprise: decide how, and write it down as a decision.
- Axe runs on each step in both themes; the dimmed editor behind may have contrast findings of its own, which are left out only by the region, never by the rule.
- The idle prefetch (`app-prefetch.ts`) does not load the tour. The service worker of the installed app has its files anyway, so it works without a network there.
- **Commit, and do not push**, in place of every other line about pushing: the run on `5a75722e` is still open, and this branch merges after `merge-changes` and `offline-app`. So do not run `gh pr ready` and do not wait for CI: write the pull request's description to `~/prefetch/dbtablesketch/guided-tour/body.md`, tick the part as "built, not ready", and say in Handoff what is left for the last look: develop merged in, `/tour` in `app-prefetch.ts` (the worker of `offline-app` keeps its files anyway), every check green, `gh pr ready`.
- `offline-app` part 5 runs beside this part and adds Help > Install app to the menu and the palette, and opens launched files on the start page. Keep your changes in `browser-diagram-list.svelte` small and in a place of their own.

## Code

Files: `apps/web/src/lib/features/guided-tour/tour-offer.ts` (new, with tests), `tour-card.svelte`, both start pages, `apps/web/tests/e2e/guided-tour-card.spec.ts`, `guided-tour-keyboard.spec.ts` (new), a server spec, `scripts/bundle-size.ts` with its test, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`, `docs/plans/11-ui-architecture.md`.

1. **`TourOffer`**: `isOffered(diagramCount, accountId)`, `answer()`.
2. **The card** on the start pages, above the templates and below the list's place, covering nothing.
3. **Keyboard and screen reader** as the facts say, with one test that takes the whole tour by keyboard.
4. **Reduced motion**: no glide, no fading, no pulse.
5. **The mark** in `bundle-size.ts`, as the server's panels have one.
6. **Changelog, comparison and plan docs**; `docs/wiki/` stays for `stable-release`.
7. **The description** of the pull request, every check read, `gh pr ready`.

## Steps

1. `git pull` on `feat/guided-tour`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- NV-10.1 has Playwright tests that name it on both builds, with two accounts in one browser on the server.
- NV-10.6 has Playwright tests that name it: the keyboard, the focus, axe on every step in both themes, and the files.
- Each criterion of NV-10 has a passing test, listed in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `firstLoadGzipBytes` holds without a change of its budget.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
