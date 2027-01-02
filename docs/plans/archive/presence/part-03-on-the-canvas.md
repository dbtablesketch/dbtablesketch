# Part 3: On the canvas

## Goal

Three people in one diagram see each other at the right place, and are gone when they go.

## Read first

1. This plan's README and part 2's Handoff.
2. RT-02 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. `docs/plans/archive/live-editor/README.md`, Decisions D4, D5 and D10.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/live/live-session.svelte.ts` reads every message in one line with the core; `presence` needs no core and must not wait for it, so it is handed on beside `onAccess`, but only after `joined` of the same connection.
- `apps/web/src/lib/features/live/fake-live-connection.ts` is the server in unit tests; `apps/web/tests/server/live-steps.ts` opens a diagram for two people.
- `apps/web/src/lib/features/canvas/canvas-view.svelte` draws `SelectionOverlays` in Svelte Flow's `ViewportPortal`; at low zoom tables are rectangles on one canvas (`table-rectangles-layer.svelte`) or names alone, and a table out of view is not in the DOM: outlines take their boxes from the light index, not from elements.
- A table that somebody drags is told when it is dropped; until then only their pointer moves.
- `apps/web/src/lib/state/viewport-state.svelte.ts` has `viewRect()` and moves the view; `apps/web/src/lib/features/shell/show-on-canvas.svelte.ts` is how a place is shown.
- No test of part 1 or part 2 has a result: the push of part 2 cancelled part 1's run. Read the Rust jobs (`rust`, `server tests (PostgreSQL 15)`: `live_presence.rs`) as well as `js` and the e2e shards, and fix what failed first, in a commit of its own.
- `placeOfObject` in the preview looks through lists for each object, which is fine for 17 tables. The real canvas has 2,000: take the boxes from the light index by id, and work a place out again only when that object, the people or the selections change, never for a pointer's move.
- Somebody can select all 2,000 tables: draw only the outlines that touch the view, as the tables are, and send no more ids than the server takes (look at the limit in `features/live/messages.rs`; decide what is sent above it).
- About 5,400 bytes of JavaScript are left of 1,040,000 for parts 3 to 5 (D11).
- Begin with the check runs of `aaad9ef5`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/presence/people-here.svelte.ts`, `apps/web/src/lib/features/presence/presence-sender.ts` (new, with Vitest files), `apps/web/src/lib/features/live/live-session.svelte.ts`, `live-saving.svelte.ts`, `apps/web/src/lib/features/canvas/canvas-view.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/server/presence-steps.ts`, `apps/web/tests/server/presence-people.spec.ts`, `apps/web/tests/server/presence-canvas.spec.ts` (new).

1. **`PeopleHere`**: the entries by connection, from `joined` and `presence`; `people` (one for each person, without oneself, all their tabs' outlines), and it is empty while not connected.
2. **`PresenceSender`**: the newest place, selection and view, at most 10 a second, the last one always sent, nothing while nothing changed or nobody else is here. The pointer is null when it leaves the canvas, over a dialog, and after 30 seconds without a move; a hidden tab sends that once.
3. **Pointers** by diagram coordinates; a pointer goes after 30 seconds at the receiver too.
4. **Selections** of an object that is deleted meanwhile go with it; a column's outline in a table that shows names alone is the table's.
5. **A click or Enter on an avatar** fits what that person sees into the own canvas, once; from Code view it shows the canvas first. Without a view of theirs (they are in Docs or Code alone) it is disabled with a reason.
6. **Tests with three people**: two zooms and the same diagram point, a tab closed (2 seconds), two tabs of one person, a guest, somebody with view only.

## Steps

1. `git pull` on `feat/presence`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-02.1, RT-02.2, RT-02.3 and RT-02.5 have Playwright tests on the server, RT-02.8's first half too.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `diagram-editor.svelte` only wires.
- Nothing is sent when one is alone.
- Tick this part in README Status and rewrite README Handoff.
