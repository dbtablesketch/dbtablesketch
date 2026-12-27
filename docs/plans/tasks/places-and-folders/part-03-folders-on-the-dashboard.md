# Part 3: Folders on the dashboard

## Goal

A person sorts a hundred diagrams and finds them again.

## Read first

1. This plan's README and part 2's Handoff.
2. DM-02 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), and DM-01 above it.
3. Handoff of `docs/plans/archive/teams-and-levels/README.md`, the lines on places (`grep -n place`).
4. The files the Code section names.

## Known facts

- `place-address.ts` has the place in the address and `addressToCorrect`, with unit tests; the folder joins it. `DashboardState.openPlace` shows Personal when a place is gone: a folder that is gone shows the place.
- `dashboard-start-page.svelte` follows the address with `window.location`, since `page.url` misses what `replaceState` changed. `/` opens the place used last.
- The design preview of the places is at `/design-preview/places/<state>` (`load-preview-places.ts`).
- The dashboard draws only the cards in view (`dashboard-grid-window.ts`). New diagram, Make a copy and Save to account ask for a place, not for a folder.
- All JavaScript was at 971,788 of 980,000 bytes after `user-management`.
- Part 2 pushed over part 1's last open checks, so `e2e (app 6/6)` and `server e2e` have not finished on any commit of this branch: read them too on the commit below.
- Begin with the check runs of `750e3ac7`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/dashboard/` (`folder-list.svelte`, `folder-dialogs.svelte`, `folders-state.svelte.ts` new; `place-address.ts`, `dashboard-state.svelte.ts`, `dashboard-page.svelte`), `apps/web/src/lib/server-api/folders-client.ts`, `apps/web/src/lib/i18n/folder-messages.ts`, the preview's places, `apps/web/tests/e2e/dashboard-folders-preview.spec.ts`, `apps/web/tests/server/dashboard-folders.spec.ts`.

1. **The preview first**: no folder, three, twenty with long names, a folder without a diagram, a member who cannot open some, a phone.
2. **Folders** above the cards of All diagrams ("All team diagrams" in a team), each with its count; none in Shared with me.
3. **An open folder** has its name as the heading, a way back, the sort of DM-01.2 and its address; a diagram made there with New diagram goes into it.
4. **New folder, Rename, Delete** in a menu, by keyboard, with DM-02.6's question; a refusal is said in the dialog.
5. **Search and Favorites** go on over the whole place, also from inside a folder: say in Decisions what a person sees then.

## Steps

1. `git pull` on `feat/places-and-folders`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-02.1's page half, DM-02.4 and DM-02.6 have Playwright tests on the server build; axe finds nothing in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of each preview state in both themes and at a width of 360.
- Tick this part in README Status and rewrite README Handoff.
