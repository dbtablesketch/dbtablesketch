# Part 5: Free and connected pins

## Goal

A pin is where its canvas thread belongs, whatever happens to the diagram.

## Read first

1. This plan's README and part 4's Handoff.
2. DS-13.1 to DS-13.3 and DS-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D36 in `docs/plans/04-decisions.md`, Free or connected.
4. The files the Code section names.

## Known facts

- While a table is dragged its place on the screen is ahead of the document: the pin follows what is drawn. The badges' layer has that solved.
- A group's box comes from its members, so its corner moves when a table is dragged in it: the pin moves with the corner.
- Show on canvas and `?discussion=` are in `showDiscussedObject` and `editor-discussions.svelte.ts`.
- A drag of a pin ends on what lies under the pointer, a table before its group, and marks it on the way; the bubble closes while it lasts.
- Connect to is the mode of Attach to another object (`apps/web/src/lib/features/discussions/attach-mode.svelte.ts`, `choosing-line.svelte`), with the canvas and the Tables list, without notes for a pin. By a click the pin goes where the click was, by the list or Enter to the top right corner.
- Work locally: do not push. The adviser pushes the branch after it has read a part; no pull request is open, so no CI runs on it. No other session changes the discussions or the pins.
- Known from part 4: with the bubble open, a table that is deleted leaves its pin at a wrong spot until the summary is read again. DS-13.2 wants no jump, neither here nor for the others: settle it in this part.
- DS-12.5's Show on canvas has to move to the pin of a deleted object too: test it here with the object deleted by somebody else.
- An answer of the summary that was on its way before a pin was moved still has the old spot. The pin must not go back to it for a moment.
- Run tools from `apps/web` or the root of this worktree only. In part 4 a tool that ran in another folder damaged an installed package.

## Code

Files: `apps/web/src/lib/features/canvas-threads/thread-pins-layer.svelte`, `apps/web/src/lib/features/canvas-threads/move-pin.svelte.ts` (new), `apps/web/src/lib/features/discussions/editor-discussions.svelte.ts`, `apps/web/src/lib/features/discussions/thread-list-row.svelte`, `apps/web/src/lib/features/discussions/thread-view.svelte`, `apps/web/tests/server/canvas-threads-places.spec.ts`, `apps/web/tests/server/canvas-threads-moving.spec.ts` (new).

1. **Following**: a drag, a group's drag, auto layout, somebody else's move, a collapsed table, the optimized view.
2. **Deleted and back** by undo, a restored version and a save by `PUT`: the pin does not jump at the deletion, also not for the others, and is connected again after it.
3. **Connecting and freeing** by drag and by the menu's Connect to and Disconnect, with the keyboard alone, onto a table in a group, a group and a note; Esc, a lost connection, a level that ended.
4. **The tab's side**: the same menu there, the name of a deleted object, Show on canvas for it.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-13.1 to DS-13.3 have server tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No drag of a pin moves the canvas or a table.
- Tick this part in README Status and rewrite README Handoff.
