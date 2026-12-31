# Part 9: Cheap frames, and ready

## Goal

A long talk with many drawings is as light as its first stroke.

## Read first

1. This plan's README and the Handoffs of parts 7 and 8 with their numbers.
2. RT-09.8 and RT-09.11 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Change what the numbers name first, and measure after each change. A change that brings nothing goes out again.
- What the adviser expects: a growing stroke can keep its finished part as a path that is not touched any more and write only its end; one's own `draftStroke` can be raw state with one change for each frame; a stroke that is finished should cost nothing in a frame; the `drop-shadow` of the laser can be a second, fainter circle when painting shows in the numbers.
- The picture stays as it is: `design-parity-*` and the preview's own tests compare it. Joining two paths must not show in the highlighter, which is see-through: two parts that lie over each other would be darker there.
- Undo, the eraser, Move and what is sent all read the points of a stroke.
- `~/prefetch/dbtablesketch/follow-and-draw-together/body.md` has the description as part 6 left it.
- The numbers from before part 8 are of run 52910322359, and those after it of the run on this branch's newest push. The adviser puts the first ones into Handoff; set the second ones beside them before anything is changed.
- `glidingStroke` copies the points of a growing stroke in each frame, also while it only waits for its time (`[...from]`), and `polyline` writes the whole path anew: that is the cost that grows with the length.
- `b9980fbf` is in `develop` now with all of #1444 (`706e9e25`). Bring `develop` in with your first push.

## Code

Files: `apps/web/src/lib/features/canvas-ui/presentation/` (`drawn-strokes.svelte`, `presentation-drawing.svelte.ts`, `shared-drawings.svelte.ts`, `others-drawings.svelte`, `laser-trail.svelte` and their tests), `docs/plans/11-ui-architecture.md`, `CHANGELOG.md`.

1. **A growing stroke** costs the same for each frame however long it is, one's own and those of others.
2. **What does not move** is not looked at in a frame.
3. **Painting**, when the numbers of part 7 show that it costs.
4. **The server**, only when its number is over the limit.
5. **The docs**: how it is played and drawn, in Who is here. The changelog's line stays as it is unless what people see changed.
6. **The description** of the pull request with the numbers before and after, every check read, `gh pr ready`.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit and push.
5. Wait until every check on the head commit has passed, then run `gh pr ready`.

## Done when

- RT-09.8 and RT-09.11 pass in the `performance` job.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No speed limit was widened.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
