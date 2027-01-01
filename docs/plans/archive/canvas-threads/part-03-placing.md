# Part 3: Placing a thread

## Goal

A person clicks a spot, types and sends.

## Read first

1. This plan's README and part 2's Handoff.
2. DS-11 and DS-06.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Commands and focus regions in `docs/plans/11-ui-architecture.md`.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/discussions/choosing-input.ts` already takes clicks on the canvas away from everything else for Attach to another object, tells a drag from a click (4 pixels) and knows tables drawn as rectangles below 15%: use it for the tool.
- Before a thread about an object goes out, the panel waits until the change that made the object is stored (D14 of `discussions-panel`). The same is needed here.
- Unsent text: `message-drafts.svelte.ts` keeps it for each thread and for a new one, and asks before the page is left.
- When the object is deleted meanwhile, DS-05.5's offer of the whole diagram: the pin is then a free one on the same spot.
- The level can change while the tool is chosen or the field is open.
- Work locally: do not push. The adviser pushes the branch after each part it has read; no pull request is open, so no CI runs on it.
- `fix/presentation-cursors` is in `develop` now (`706e9e25`): each tool has a pointer of its own there (`presentation-cursors.ts`), and Select has the arrow. This branch does not have it; the adviser brings `develop` in later. Give the Thread tool its cursor by `thread-cursor.ts` alone, so the two do not meet.
- The preview shows the dots of a table's columns under the pointer while the tool is chosen. On the real canvas they must not start a line, and in the preview they go too (CV-19).
- Another session works on files that hold a diagram: leave the import and export dialogs alone. This part needs no `cargo` command.

## Code

Files: `apps/web/src/lib/features/canvas-threads/thread-tool.svelte.ts` and its test, `apps/web/src/lib/features/canvas-threads/new-canvas-thread.svelte` (new), `apps/web/src/lib/features/discussions/editor-discussions.svelte.ts`, `apps/web/src/lib/features/shell/`, the registry of commands, `apps/web/src/lib/server-api/discussions-client.ts`, `apps/web/tests/server/canvas-threads-placing.spec.ts` (new).

1. **The tool** in the toolbar, the palette, the shortcuts sheet and on C, but not while somebody types.
2. **The click** on each kind of object, on a table's column, on a line and on nothing.
3. **Send**, Esc, a click elsewhere with and without text, and a failed request.
4. **By keyboard** as DS-11.5 says, with what is happening announced.
5. **The levels** view, comment and edit, and a guest.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-11.1, DS-11.2, DS-11.4 and DS-11.5 have server tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No undo step, no selection and no request before Send.
- Tick this part in README Status and rewrite README Handoff.
