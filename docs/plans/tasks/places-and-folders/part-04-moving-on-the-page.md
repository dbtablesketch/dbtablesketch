# Part 4: Moving on the page

## Goal

A person moves a diagram knowing who loses it.

## Read first

1. This plan's README and part 3's Handoff.
2. DM-02.3 and DM-06.4 to DM-06.7 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. TM-01.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `diagram-card-menu.svelte` offers what `allowedActionsOf` (`features/diagrams/access-level-rules.ts`) allows; row A5 needs the person's role in the team, not only their level.
- `account-place-field.svelte` in `features/diagrams/` is the choice of a place, `account-places.ts` reads the places.
- The editor keeps the place of the open diagram for the way back and for Switch diagram; after a move from Diagram settings both have to follow.
- `tests/team_diagrams.rs` deletes a team with a folder put in by hand; the test of the static build that lists its requests is found with `grep -rn 'api/' apps/web/tests/e2e`.
- `develop` has moved on (`c2015b52`, the fold of `user-management`). Merge it in with your first push (`git merge origin/develop -m "chore:[#104] merge develop into feat/places-and-folders"`), so the last run is on what will be merged.
- This is the first full run for parts 2 and 3. Expect tests to mend, and mend them in commits of their own before the new work.
- Begin with the check runs of `c4235feb`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/diagrams/` (`move-diagram-dialog.svelte`, `move-diagram-state.svelte.ts` new), `apps/web/src/lib/features/dashboard/diagram-card-menu.svelte`, Diagram settings, `apps/web/src/lib/server-api/`, the preview's places, `apps/web/tests/server/move-diagram.spec.ts`, `apps/web/tests/e2e/static-without-places.spec.ts`, `crates/dbtablesketch-server/tests/team_diagrams.rs`, `CHANGELOG.md`.

1. **Move to folder** in a card's menu: the folders and No folder, not shown while the place has none or below edit.
2. **Move to** in a card's menu and in Diagram settings, shown only to who may (A4, A5), with the places left: "4 people lose access." and the public link that stays, before the button works.
3. **After it** the card leaves the list, the focus goes on, and a message names the place with a way there; in the editor the diagram stays open.
4. **Refusals** (403, 404 meanwhile) are said in the dialog, and nothing moves on the page.
5. **DM-06.7** on the static build and on `/draw`: none of it shows and no route is asked.
6. **TM-01.8** with folders made through the API, and its dialog's count.
7. **The changelog**, the size budget with its numbers, and the pull request's description.

## Steps

1. `git pull` on `feat/places-and-folders`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DM-02.3, DM-06.4, DM-06.5's dialog and DM-06.7 have Playwright tests, TM-01.8 its Rust test with folders.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Look at the pictures of the dialogs in both themes and at a width of 360.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
