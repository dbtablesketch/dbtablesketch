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
- **After part 8**, the `performance` job of run 52913777845 on `1f595aa9`, all 46 tests passed (its log: `~/prefetch/dbtablesketch/follow-and-draw-together/performance-after.txt`, the one before: `before-clean.txt`). First attempts, before and after: the laser moved in 86.6% and 100% of the frames, its longest stop 200 and 18 ms, its trail 61.7 and 1.2 px off; with messages up to 80 ms late 72.8% and 100%, 150 and 24 ms. A stroke 100% and 100%. The delay in the middle 117 to 121 and 158 to 159 ms: the price of the smoothing. The preview's stroke 16.2% and 100%, 185 and 20 ms.
- **What it costs now**, before and after part 8: five draw 9.1 and 12.0% busy, 30.5 and 44.8% on a processor four times slower; five use the laser 11.3 and 20.3%, 45.4 and 76.6%; a stroke of 100 points 5.8 and 7.1%, of 3000 points 8.7 and 10.4% (34.9 and 41.3%); the server 1.2 and 1.6% of a core. The two runs may have had different processors, so read them as a direction. **Begin with the laser of others**, the dearest line, then the growing stroke.
- The same commit can pass and fail on two runners (#1485). From #1484 on the job prints its processor: compare numbers of the same processor when you can.
- Hold your first push until the three jobs `server e2e (1/5)`, `(2/5)` and `(3/5)` of run 52913777845 have ended, and mend what they find in a commit of its own.
- It belongs to 1.0.0: mark it ready, the adviser merges it after 0.5.0.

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
