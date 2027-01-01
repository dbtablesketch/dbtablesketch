# Part 5: Drawing together

## Goal

People who present the same diagram see each other's drawings as they are made.

## Read first

1. This plan's README and part 4's Handoff.
2. RT-08 and RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), RT-09.
3. Parts 1 and 4 in Handoff (`git log -p docs/plans/archive/follow-and-draw-together/README.md`).
4. The files the Code section names.

## Known facts

- `PresentationDrawing` (`apps/web/src/lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts`) replaces `strokes` at every step, also at undo, and its stroke ids are numbers of the page: made unique for others by the connection they come from.
- So the steps can be found by comparing the last sent list with the one now, when a message is due. A stroke that is drawn is `draftStroke`, and goes to `strokes` with the same id.
- While it is drawn, a pen or highlighter stroke only gets more points, and an arrow or a box changes its second one. The Move tool (CV-20.12) changes all points of a finished one, ten times a second: a step of its own, move by x and y, keeps that small.
- `reset()` runs when presenting ends, and the toggle is off after it (RT-09.1). `PresenceSender` is the pattern for sending at most 10 a second.
- The laser's trail is made here from the places that arrive, ten a second: `moveLaser` keeps points for 600 ms.
- A text is drawn by Svelte as text (RT-09.6). Never build markup from it.
- D8: a laser and the end of a stroke of somebody else glide between the places that arrive, with no more messages. `other-pointers.svelte` has the way pointers do it. Look at `~/prefetch/dbtablesketch/drawing-speed/measure.mjs`, which compares how busy the page is with and without others.
- The Handoff's "For part 5, the messages" is the contract with the server, and `docs/plans/09-core-interface.md`, Drawing together, says the rest. Two things that are easy to miss: a stroke put again with `before` null goes to the top, so name the one above it unless it is the newest; and the server passes over `sharing` without an answer until a `presence` has said that the person presents.
- `too_many_messages` can come several times while somebody is refused, up to 20 a second: say "There are too many drawings to share." once and not for each.
- Try `drawingSteps` against the server's rules in a test of the browser: a small copy that takes steps as `EditorCopy` in `shared_drawings.rs` does.
- The other session works on the assistant's panel, the discussion badges and `ai-menu.svelte`. Leave those alone; both change `diagram-editor.svelte`, so keep what you add there small and in one place.
- Work locally: nothing is pushed (README, Local only for now). This part should need no Rust.
- No test of parts 1 to 4 has run.

## Code

Files: `apps/web/src/lib/features/canvas-ui/presentation/drawing-steps.ts`, `apps/web/src/lib/features/canvas-ui/presentation/drawing-sender.ts`, `apps/web/src/lib/features/canvas-ui/presentation/shared-drawings.svelte.ts` with their tests (new), `others-drawings.svelte`, `drawing-sharers.svelte`, `presentation-bar.svelte`, `apps/web/src/lib/features/live/live-session.svelte.ts`, `apps/web/src/lib/features/canvas/canvas-view.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/server/draw-together.spec.ts` (new).

1. **`drawingSteps(sent, now)`**: the steps from one list to the other; applying them gives the other list (a test with random strokes, undo, redo, erasing and Clear all).
2. **`DrawingSender`** while the toggle is on: at most 10 messages a second with the laser in them, whole again after a new connection.
3. **`SharedDrawings`** keeps what the others share, by connection, and nothing of it is in `PresentationDrawing`.
4. **The toggle, who shares, the live region**, and "There are too many drawings to share." when the server refuses.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-09.1, RT-09.2, RT-09.4 and RT-09.5 have tests that name them, RT-09.2 with three people at two zooms and one who does not present.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With the toggle off no `drawing` message is sent (the test reads the socket).
- Tick this part in README Status and rewrite README Handoff.
