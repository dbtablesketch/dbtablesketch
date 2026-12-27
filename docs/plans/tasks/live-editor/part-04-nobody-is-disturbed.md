# Part 4: Nobody's work is disturbed

## Goal

Somebody else's change never costs a person their place, their text or their drag.

## Read first

1. This plan's README and part 3's Handoff.
2. RT-01.8, RT-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `onChange` of the session patches the light index, the render cache and the panels by id; `openCount` reloads everything, which only Restore and a whole import should need.
- `document-replacement.svelte.test.ts` has what happens when a whole document comes in.
- Undo waits for edits on their way (`#pendingEdits`).

## Code

Files: `apps/web/src/lib/state/` (`diagram-index`, `render-cache`, `selection-state`, `layout-state`), `apps/web/src/lib/features/canvas-ui/`, `apps/web/src/lib/features/inspector/`, `apps/web/src/lib/features/tables-panel/`, `apps/web/src/lib/features/diagrams/create-diagram-commands.ts`, `apps/web/tests/server/live-nobody-disturbed.spec.ts`, `apps/web/tests/server/live-undo.spec.ts` (new).

1. **Typing in a field** (a table's, a column's, a comment, a cell of sample data): the text and the cursor stay when the object changes, and what is typed is sent when the field is left, also for the same field.
2. **Dragging** a table, several, a handle or a line: the drag goes on and ends where the person lets go. A dragged table that is deleted meanwhile ends the drag with the notice.
3. **Selection, pan and zoom** stay; what is deleted leaves the selection. Open menus, dialogs and pickers stay while their object does.
4. **A panel or dialog whose object is deleted** closes with "Omar deleted this table." for each kind.
5. **A whole document** from somebody else (Restore, an import, a `PUT`) keeps pan and zoom and what is still there of the selection.
6. **Undo and redo** (RT-05.1): the menu names one's own step only; RT-05.6 with others editing in between, as a Rust test with seeds.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-01.8 (each case), RT-05.1 and RT-05.6 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Compare the canvas with `/d/online-shop` after an incoming change: hover, focus and tab order are as before.
- Tick this part in README Status and rewrite README Handoff.
