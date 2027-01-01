# Part 8: Smooth for whoever watches

## Goal

What others draw flows like the hand that draws it.

## Read first

1. This plan's README and part 7's Handoff with its numbers.
2. RT-09.2 and RT-09.7 to RT-09.10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Drawing together in `docs/plans/09-core-interface.md`.
4. The files the Code section names.

## Known facts

- Read the `performance` job of the pull request first: the numbers of part 7 decide what is worth changing, and the list below is only what the adviser expects. Leave out what the numbers do not ask for, and say so.
- RT-02.7 and RT-09.7 stay: an editor sends at most 10 messages a second, and gets at most 20. Smoothness comes from what is in a message and from how it is played, not from more of them.
- A delay that is always the same looks smooth, and one that changes looks laggy. Playing a little behind on purpose is better than stopping.
- A change of the messages goes into the server, `packages/core-protocol` with `live-messages.json`, the fake connection, the preview and `09-core-interface.md` together. Nothing of it is released, so no older editor has to be thought of.
- One's own drawing never waits for anything.
- Begin with what the owner saw: the design preview gives its made-up people a time that goes on every 100 ms (`elapsedMilliseconds` in `preview-editor.svelte`), so nothing glides there. Give it the time of each frame, and only while somebody draws, as in the editor. This needs no number first.
- The "before" numbers come from the `performance` job of the first CI run of the pull request. Work locally meanwhile, and hold your first push until that job has ended, since a push cancels it. Copy its four tables into Handoff before you push. If it is not over when your work is, end the part without a push, say so in the end report, and the adviser pushes.
- `b9980fbf` (the test of the account button) is merged in.
- Other failures of that first run, of parts 1 to 6, are yours too: collect all of them and fix them in as few pushes as you can, before the smoothing or after it.
- The session of `canvas-threads` uses cargo now. Before a cargo command look that no other one runs (`pgrep -l cargo`), and wait for it.

## Code

Files: `apps/web/src/lib/features/canvas-ui/presentation/` (`drawing-glide.ts`, `drawing-sender.ts`, `shared-drawings.svelte.ts`, `laser-trail.svelte` and their tests), `packages/core-protocol/src/live.ts`, `crates/dbtablesketch-server/src/features/live/` (`messages.rs`, `shared_drawings.rs`), `apps/web/src/lib/features/design-preview/preview-others-drawings.ts`.

1. **A steady clock for what is played**: places are shown a fixed time after they were drawn, a little longer than the usual gap between two messages, so that a late one still comes in time. It catches up gently after a long gap, without a jump that anybody sees, and ends at the true place.
2. **The laser's way** and not only its newest place: the places since the last message, a bounded number, each with how long after the first it was. The server keeps the newest place for whoever comes later. Its trail is drawn as a curve through them.
3. **No lost turn**: what cannot be sent because the network has not taken the last message goes out as soon as it can, within the limit of 10 a second.
4. **Moved strokes, arrows and boxes** glide by the same clock.
5. **Reduced motion** jumps, as before.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit and push.

## Done when

- RT-09.9 and RT-09.10 pass in the `performance` job, with late messages too.
- RT-09.2's 500 ms and RT-09.7's limits still have their passing tests.

## Review before ending

- No em-dash characters.
- The preview and the editor play by the same code.
- Handoff has the numbers before and after, side by side.
- Tick this part in README Status and rewrite README Handoff.
