# Part 3: Badges on the canvas

## Goal

A badge says what waits, leads there, and is gone when nothing does or nobody wants it.

## Read first

1. This plan's README and part 2's Handoff.
2. DS-03, DS-07.4 and DS-08 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `GET .../discussions/summary` answers the numbers for each object, `unread_count` and `discussion_count` (`crates/dbtablesketch-server/src/features/discussions/dto.rs`); `DiscussionsState.listThreadsOf` filters what it has read to one object since `discussions-panel`: let it ask the server with part 1's filter.
- `EditorDiscussions` (`apps/web/src/lib/features/discussions/editor-discussions.svelte.ts`) loads the panel only when its tab is first shown, so the summary lives outside that file's loaded part; `showThread` and `askForThread` are the pattern for opening the panel from a badge. While `end` is set or another account is signed in, nothing is read.
- Mark all as read is disabled when nothing unread is among the threads loaded in the shown tab, also when the other tab has some: the summary's `unread_count` settles that.
- The marked place for DS-07.4 is in `expectNoDiscussions` of `discussions-nowhere-in-public.spec.ts`.
- `apps/web/src/lib/state/layout-state.svelte.ts` keeps choices in this browser. `Mod+Alt+;` is matched by the key's position on layouts where `;` moves: `apps/web/src/lib/commands/shortcuts.ts` says how.
- Compare mode, a version's preview, presentation mode, the docs, the shared view and the embeds are the same canvas or parts of it: the layer is given to the editor's own canvas alone.
- Image export draws its own picture; the thumbnail and the share image use it.
- D9 stands for now: no badge on a table collapsed by itself. Build it as the preview has it.
- `large-diagram-pictures` (#1268) runs beside this one and changes how the thumbnail and the share image are drawn. For DS-08.3 test what they show, not how they are made.
- Write the times of `live_batch_speed` from part 2's run into Handoff, beside those of `7b11a114` there.
- `placeBadges` is measured with 500 threads on 2,000 tables in this part: while panning it runs for each frame, so keep what does not depend on the view out of that step.
- Begin with the check runs of `f95e6097`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.
- `placeBadges` keeps a badge off tables, notes and names, but not off other badges: a group's and that of the table in its corner, or two tables that touch, can lie over each other from 50% down. Let each badge count those placed before it as obstacles, with a unit test.

## Code

Files: `apps/web/src/lib/features/discussions/discussion-summary.svelte.ts` (new, with a Vitest file), `apps/web/src/lib/features/discussions/discussion-commands.ts`, `apps/web/src/lib/features/canvas/canvas-view.svelte`, `canvas-state.svelte.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `right-panel.svelte`, `menu-bar.svelte`, `apps/web/src/lib/state/layout-state.svelte.ts`, `apps/web/tests/server/discussions-badges.spec.ts`, `apps/web/tests/server/discussions-badges-hidden.spec.ts`, `apps/web/tests/server/discussions-badges-many.spec.ts` (new).

1. **`DiscussionSummary`**: read as the plan's Decisions say, one request at a time, a late answer dropped by its `discussion_count`; an own write changes the number at once.
2. **A click or Enter** opens the panel with that object's threads, a line with its name and All discussions.
3. **Unread**: the dot of the badge, of the thread, and the number on the tab.
4. **View > Show discussion badges** with its shortcut, only on a server, remembered for every diagram.
5. **Nowhere else**: export, thumbnail, share image, presentation, a version, compare, the shared view and both embeds (DS-07.4's marked place).
6. **500 threads on 2,000 tables**: one request before the panel opens, and pan and zoom in PF-01.4's budgets.

## Steps

1. `git pull` on `feat/discussion-badges`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-03.1 to DS-03.4, DS-03.7, DS-07.4 and DS-08.1 to DS-08.3 have Playwright tests on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Without a discussion the canvas has no element more than before.
- Tick this part in README Status and rewrite README Handoff.
