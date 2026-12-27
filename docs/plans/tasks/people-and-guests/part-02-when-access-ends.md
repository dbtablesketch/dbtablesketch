# Part 2: When access ends

## Goal

Somebody whose access is lowered keeps their work and knows what happened.

## Read first

1. This plan's README and part 1's Handoff.
2. TM-03.5, TM-03.6, SH-01.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SV-06.10 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- A refused save arrives as a `StorageError` with `serverCode` (`forbidden`, `not_found`); the conflict question of SV-06.10 in `diagram-storage-controller.svelte.ts` has Save as a copy.
- `GET /api/diagrams` answers `access` for each entry; `DashboardDiagram` does not read it. The card's menu is `diagram-card-menu.svelte`.
- A 404 on a save can also mean the diagram was deleted; today's text for that stands in the controller.
- The recovery draft below edit stays as part 1 built it: offered, then copied or exported, never saved.
- Begin with the check runs of the branch's newest commit (the handover after `a6065991`; its push cancels the run of the one before).

## Code

Files: `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/features/dashboard/`, `apps/web/src/lib/storage/server-storage.ts`, `apps/web/src/lib/features/sharing/shared-view.svelte` and what opens it, `apps/web/tests/server/access-lowered.spec.ts`, `dashboard-access.spec.ts`.

1. **403 on a save**: nothing is stored, the editor turns read-only with "You can no longer edit this diagram.", the changes stay on screen and in the crash copy, with Save as a copy and Export.
2. **404 on a save**: "You no longer have access to this diagram." with the same two ways out. No further autosave is sent in either case.
3. **Save as a copy** makes a personal diagram (D22 of `teams-and-levels`), also from the read-only state.
4. **The card** shows the level when it is view or comment; its menu has no Edit below edit and no Delete below admin; the lists a copy can be added to leave out diagrams below edit.
5. **A card whose access ended** says so when used, and is gone after the next reload.
6. **Open in editor** on the shared view shows for every level but none. Find how it knows the owner today, and let the level decide.
7. **Tests**: an admin lowers the level through the API while the person has unsaved changes; both levels; the database's revision is unchanged.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-03.5 and TM-03.6 have Playwright tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No change is lost in any order of save, autosave and refusal.
- Tick this part in README Status and rewrite README Handoff.
