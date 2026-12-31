# Part 7: Measure how smooth and how costly it is

## Goal

Numbers say how smooth drawing together looks, how late it is and what it costs, before anything is changed.

## Read first

1. This plan's README: Decisions D4, D5, D8, D11, D15 and D18, and Handoff.
2. RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. `apps/web/tests/performance/draw-together-speed.spec.ts`, and `installFrameRecorder` in `canvas-speed-pages.ts` beside it.
4. The files the Code section names.

## Known facts

- What the adviser read in the code, as suspicions to measure and not as findings:
  - The sender sends every 100 ms (`sendDrawingEveryMilliseconds`), the server writes at most every 50 ms (`PRESENCE_INTERVAL`), and the glide takes 100 ms (`glideMilliseconds`). The glide ends just when the next place should be there, so each message that is late by a few milliseconds makes the pen stand still, and then go faster.
  - `LiveSession.sendDrawing` answers false while `bufferedAmount` is not 0, and the sender waits another 100 ms.
  - Of the laser only the newest place goes out, so a quick curve becomes ten straight pieces a second, and the trail has corners.
  - While anything moves, `now` changes with each frame: `glidingDrawings` copies the points of every growing stroke, and `polyline` in `drawn-strokes.svelte` writes its whole path anew. That grows with the length of the stroke, for each person who draws.
  - One's own stroke: `draftStroke` is deep `$state`, so each pointer move reads all its points through proxies; `record()` takes a snapshot of every stroke.
  - The drawings are large SVG elements over the canvas, and the laser has a `drop-shadow`: painting may cost more than scripts.
- `~/prefetch/dbtablesketch/drawing-speed/measure.mjs` measured the preview once: 10 to 13% busy, before the glide was there. It shows how to read `Performance.getMetrics` and to slow the processor down over CDP.
- The runner draws without a graphics card. Compare with the same page while nobody shares, in the same run, and not with a number from another computer.
- The owner tried it in the design preview in a dev build, so the preview is measured too, apart from the server.
- No test runs on the laptop. The adviser opens the pull request after this part, and the first numbers come from its `performance` job.

## Code

Files: `apps/web/tests/performance/drawing-smoothness-pages.ts` (new), `apps/web/tests/performance/draw-together-smoothness.spec.ts` (new), `apps/web/tests/performance/draw-together-speed.spec.ts`, `performance-budgets.json`, `docs/plans/acceptance/05-sharing-teams.md`, `docs/plans/acceptance/README.md`.

1. **The criteria first**, after RT-09.8, with their count in the acceptance README:
   - RT-09.9: while somebody draws or points without a stop, their stroke and their laser move in at least 95% of the watcher's frames, and never stand still for more than 100 ms, also when messages come up to 80 ms late; the laser's trail follows a quick circle within 3 pixels at 100%.
   - RT-09.10: from the pen of the one to the screen of the other it takes at most 250 ms in the middle and 400 ms for 95 of 100 places, on a server on the same computer.
   - RT-09.11: with five people drawing on the 500-table diagram the watcher's page is at most 25 points busier than while they only move their pointers, and a frame costs the same with a stroke of 3,000 points as with one of 100 (at most 1.5 times). The server's process needs at most 10% of one core for it.
   These numbers are the adviser's first guess. When the measurement shows that one makes no sense, write the better number and the reason into Decisions; never loosen one to let the code pass.
2. **What the watcher sees**: a recorder in the page that reads at each frame where the end of the other's stroke and laser is drawn (from the elements, by `data-others-drawings` and `data-other-laser`), and works out the share of frames that moved, the longest stop, the longest jump and how far the trail is from the true curve.
3. **The delay**: the other person's places carry their time, in a known curve, so that each drawn place tells when it was sent.
4. **What it costs**: `TaskDuration`, `ScriptDuration`, `RecalcStyleDuration` and `LayoutDuration` for a second, and the script's time for a frame, for: nobody shares; five move pointers; five draw; five use the laser; a stroke of 100 and of 3,000 points that grows. Each as it is and with the processor four times slower. The processor time of the server's process from `ps` before and after.
5. **Late messages**: the same with each message held for 0 to 80 ms by a fixed list of numbers, not by chance, so that two runs are alike.
6. **A table in the log** and as an attachment, one line for each case. Print it before any limit is checked, so a red test has all its numbers. At most two minutes for the whole file, as several tests that do not need each other.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit and push.

## Done when

- RT-09.9 to RT-09.11 are in the acceptance file, each with a test that names it.
- `bun scripts/acceptance.ts` finds nothing wrong with the counts.
- Handoff says which of the new tests should fail before parts 8 and 9, and why.

## Review before ending

- No em-dash characters.
- Nothing of the feature itself is changed.
- Tick this part in README Status and rewrite README Handoff.
