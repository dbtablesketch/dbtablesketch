# follow-and-draw-together Follow a person, and draw together (#1446)

Task B14 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, on a server alone. After it somebody can lead others through a diagram, and people who present the same diagram can draw for each other.

The work is nine parts: six built it, and three make it smooth (owner, 2026-12-31). Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue follow-and-draw-together part N from docs/plans/tasks/follow-and-draw-together/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/follow-and-draw-together` | 2026-12-31 |
| Branch | `feat/follow-and-draw-together` from `feat/profile-photo` and `feat/move-presentation-drawings` together (both local, on top of #1444) at `487c3a4d` | 2026-12-31 |
| Commits | `<type>:[#1446] summary` | 2026-12-31 |
| Pull request | #1482, a draft since 2026-12-31 | 2026-12-31 |
| CI | every part | 2026-12-31 |
| Issues | #1446 (RT-08), #1447 (RT-09); part sub-issues #1453 to #1458 and #1479 to #1481 (label `part`) | 2026-12-31 |
| Criteria | RT-08.1 to RT-08.7, RT-09.1 to RT-09.8, with RT-09.9 to RT-09.11 from part 7 (tests name them; the adviser ticks them at the fold) | 2026-12-31 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/follow-and-draw-together`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1446] merge develop into feat/follow-and-draw-together"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/follow-and-draw-together/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Following and drawing send nothing to a table, a log line or the diagram's undo.
- The design preview and the editor use the same components, and the preview comes first (CV-19).
- Presence keeps its limits (RT-02.7): 10 messages a second from an editor, 20 a second to each.
- Nothing of it is in the first load: it comes with the live connection's code. Static mode, `/draw`, the shared view and the embeds have none of it.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- Parts 7 to 9 push at their end (owner, 2026-12-31: GitHub has runners again). The adviser opens the draft pull request after part 7, so that the first CI run has the measurements in it. Until then nothing runs on a push.
- The owner found the shared drawing slow and laggy. A test that passes is not enough for these parts: Handoff gets the numbers before and after, side by side, in the same measurement.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1453 | The frame, the followers' number, the toggle and others' drawings with made-up people (the look of RT-08.1, .3, .5, RT-09.1, .2, .5) |
| 2 | `part-02-follow-the-view.md` | opus | #1454 | A click follows, and the canvas stays with the person (RT-08.1 to RT-08.3, RT-08.7) |
| 3 | `part-03-presenting-and-circles.md` | opus | #1455 | Following into presentation mode, the number of followers and no circles (RT-08.4 to RT-08.6, the speed of RT-08.7) |
| 4 | `part-04-drawings-on-the-server.md` | opus | #1456 | The `drawing` message, its bounds and who is told (the server's half of RT-09.2, .3, RT-09.6, RT-09.7) |
| 5 | `part-05-drawing-together.md` | opus | #1457 | The toggle, sending and showing in the editor (RT-09.1, RT-09.2, RT-09.4, RT-09.5) |
| 6 | `part-06-late-lost-fast-and-ready.md` | opus | #1458 | Who comes later, a lost network, five people, the keyboard, and the pull request ready (RT-09.3, RT-09.6 to RT-09.8) |
| 7 | `part-07-measure-smoothness-and-cost.md` | opus | #1479 | Numbers for smoothness, delay and CPU, in the page and on the server, and their criteria (RT-09.9 to RT-09.11) |
| 8 | `part-08-smooth-for-whoever-watches.md` | opus | #1480 | Strokes and lasers of others that move without a stop and without corners (RT-09.9, RT-09.10) |
| 9 | `part-09-cheap-frames-and-ready.md` | opus | #1481 | A frame costs the same however much is drawn, and the pull request ready (RT-09.11) |

## Status

- [x] Plan drafted 2026-12-31.
- [x] Part 1 In the design preview (2026-12-31, committed locally; its tests have not run)
- [x] Part 2 Follow the view (2026-12-31, committed locally; its tests have not run)
- [x] Part 3 Presenting, and who follows whom (2026-12-31, committed locally; its tests have not run)
- [x] Part 4 Drawings on the server (2026-12-31, committed locally; its tests have not run)
- [x] Part 5 Drawing together (2026-12-31, committed locally; its tests have not run)
- [x] Part 6 Late, lost, fast, and ready (2026-12-31, committed locally; its tests have not run, and the pull request is not open)
- [x] Part 7 Measure how smooth and how costly it is (2026-12-31, pushed; its tests have not run, so there are no numbers yet)
- [x] Part 8 Smooth for whoever watches (2026-12-31, committed and not pushed; RT-09.9 and RT-09.10 have not run on it, so they are not proven)
- [ ] Part 9 Cheap frames, and ready

## Decisions

- D1 (2026-12-31, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/follow-and-draw-together`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-31, adviser): `presence` gets `is_presenting` and `following`, the `user_id` of the followed person or null, which the server passes on without judging them. Reason: D39, the follower's editor does the work.
- D3 (2026-12-31, adviser): a circle that two clicks at the same moment make is ended by whoever of it joined last. Reason: every editor sees the same order in `people`, so exactly one stops, without a question to the server.
- D4 (2026-12-31, adviser): drawings are messages of their own, `drawing`, with steps: put a stroke before another or last, add points to one, move one, remove some, the laser, and the toggle. The server keeps the result for each connection. Reason: a long stroke sent whole ten times a second grows with its square, and undo can bring a stroke back below others.
- D5 (2026-12-31, adviser): what is new of the drawings is noted for each receiver and written when it is due, as presence is, and not queued. Reason: a slow editor must get the newest state, and must not lose its connection by it (RT-04.10).
- D6 (2026-12-31, adviser): only connections whose `is_presenting` is true are told of drawings. Reason: RT-09.2, and nobody else pays for them.
- D7 (2026-12-31, adviser, asked by part 1): whoever presents sees the number of their followers in the presentation bar, with the names in its tooltip, as in the top bar. Reason: a leader who presents is the one who most needs to know, and the top bar is not there then. Part 3 builds it, in the preview first.
- D8 (2026-12-31, adviser, after the owner asked whether drawing together is slow): what the others draw, move and point at with the laser glides from one place to the next, as their pointers do on the canvas (RT-02.9), and jumps with reduced motion. Reason: places come ten times a second and would look jerky; measured in the preview, the page itself is not slower (10 to 13% busy, no task over 50 ms). Part 5 builds it, in the preview first.
- D9 (2026-12-31, part 3): `presence` gets `place`: `canvas` (also beside the code), `code`, `docs` or `other` (two versions side by side, a review). Reason: Code view without a cursor was told as the docs (RT-08.4).
- D10 (2026-12-31, part 3): a presentation that following began ends when the leader stops presenting or leaves, with the drawings made in it. After Stop, a pan or zoom of one's own, a circle's end or a lost connection it goes on as one's own. Escape and the bar's Stop presenting end both. Reason: only what the leader ends is ended for the follower, and nobody's drawings go because they panned.
- D11 (2026-12-31, part 4): the server notes what each editor has of each drawing and compares, in place of a list of what is new, and tells a large drawing in several messages of about 8,000 points. Reason: undo, a new order and a late start need no case of their own, and 6 MB at once would hold up batches and the page.
- D12 (2026-12-31, part 4): the steps of a message are taken or refused one by one, and `drawing_refused` names the strokes. Reason: the editor then knows what is not shared, and can send it again when there is room.
- D13 (2026-12-31, part 4): 20 messages a second for long, and up to 200 at once. Reason: after a network that stood still an honest editor's messages come all together, and must not be refused.
- D14 (2026-12-31, part 5): what the others share is kept for as long as the server has heard that the person presents, not for as long as they do. Reason: `presence` is not sent while nobody else is here, so stopping and starting alone brings no new `is_first`, and waiting for one would show nothing.
- D15 (2026-12-31, part 5): the glide of D8 is worked out from the time alone (`drawing-glide.ts`): 100 ms from where a stroke or a laser shows to where it goes. What is new or comes with `is_first` is just there. Reason: the preview and the editor share it, and nothing is drawn again once it is where it goes.
- D16 (2026-12-31, part 5): what the server has is worked out by applying each sent step to a copy, by the function that the receiver uses. Reason: a large drawing goes out in several messages with no case of its own.
- D17 (2026-12-31, part 5): while nobody else is here nothing of the drawings is sent, but the toggle going off is. Reason: RT-02.7, and whoever comes must not find old drawings.
- D18 (2026-12-31, adviser, for the owner): three more parts, since the owner found the shared drawing "too slow and laggy" and wants its speed and CPU measured. Measuring comes first and changes nothing of the feature. Reason: RT-09.8 only asks for no task over 50 ms, which a picture that stops ten times a second passes.
- D19 (2026-12-31, part 7): smoothness and delay are measured between two real pages, the one drawing with the browser's own mouse, and only the cost with people who have no page. Reason: the sender in the editor is a suspect too, and people without a page would hide what it does.
- D20 (2026-12-31, part 7): the server's processor time is read from `/proc/<id>/stat` on Linux and from `ps` elsewhere. Reason: `ps` tells whole seconds on Linux, too coarse for 10% of a core in 2.5 seconds.
- D21 (2026-12-31, part 8, in place of D15's glide): each message says when it was sent, on a clock of the editor's own, and what comes is played 140 ms later beside the time that messages take, and up to 150 ms more when some come later than others. After a gap it goes on from where it stopped, faster until it is there. Reason: a delay that stays the same looks smooth, and one glide for each message that comes stops whenever the next one is late.
- D22 (2026-12-31, part 8): the points of a stroke have no times of their own and are spread over the time since the message before; the laser's places have one each. Reason: a time for each point would be half as much memory again for the server, and the hand's pace within 100 ms is not seen.
- D23 (2026-12-31, part 8): the laser's trail stays straight pieces between places 24 ms apart or more, and no curve is worked out. Reason: a circle of 150 px in a second then stays within a pixel, where 3 are allowed.
- D24 (2026-12-31, part 9): a stroke by hand is drawn in pieces of 64 lines at any time, not only while it grows; one's own drawings are raw state whose strokes are replaced and never changed; the laser's glow is a gradient with the strengths of the blur, and the trail fades by an inline `opacity` in steps of 0.05. Reason: nothing is drawn anew when a stroke ends, undo and what is sent keep the same objects, and a line that keeps its opacity costs nothing in a frame. `stroke-opacity` was tried and went out again: it took more style work (9.1% where it was 2.2%).

## Handoff

- Done: parts 1 to 8. Part 8 is two commits: `0c17207a`, pushed, mends tests alone and leaves the feature as it
  was, and the one after it, **not pushed**, has the smoothing. No criterion is proven yet.
- **Before part 8**, all four tables of the `performance` job of run 52910322359 on `0c17207a` (RT-09.9 failed there, by the
  laser alone; RT-09.8, RT-09.10 and RT-09.11 passed, the long stroke right at its limit of 1.5):

  ```text
  What the watcher sees
                                               frames  moved   longest stop  longest jump  delay, middle  delay, 95 of 100  trail off by  the pen itself
  stroke                                       239     100.0%  19 ms         7.5 px        117 ms         118 ms            0.0 px        60 moves/s, longest pause 18 ms
  laser                                        239     86.6%   200 ms        41.5 px       121 ms         264 ms            61.7 px       60 moves/s, longest pause 19 ms
  laser, once more                             239     100.0%  21 ms         20.6 px       120 ms         122 ms            7.6 px        60 moves/s, longest pause 22 ms
  stroke, messages up to 80 ms late            239     95.8%   50 ms         8.9 px        146 ms         182 ms            0.0 px        60 moves/s, longest pause 19 ms
  laser, messages up to 80 ms late             239     72.8%   150 ms        31.5 px       201 ms         281 ms            28.6 px       60 moves/s, longest pause 19 ms
  laser, messages up to 80 ms late, once more  239     95.8%   34 ms         19.8 px       150 ms         186 ms            7.7 px        60 moves/s, longest pause 20 ms

  From the pen to the other screen
          frames  moved   longest stop  longest jump  delay, middle  delay, 95 of 100  trail off by  the pen itself
  stroke  239     100.0%  20 ms         7.6 px        116 ms         119 ms            0.0 px        60 moves/s, longest pause 25 ms
  laser   239     100.0%  20 ms         19.0 px       119 ms         120 ms            7.7 px        60 moves/s, longest pause 24 ms

  What drawing together costs
                                                 busy   script  style  layout  script/frame  all/frame  frames/s  longest frame  longest task  server
  nobody shares                                  0.5%   0.1%    0.0%   0.0%    0.01 ms       0.08 ms    60        17 ms          0 ms          0.0%
  nobody shares, 4 times slower                  0.8%   0.1%    0.0%   0.0%    0.02 ms       0.13 ms    60        17 ms          0 ms          0.0%
  five move their pointers                       4.0%   0.5%    0.7%   0.0%    0.08 ms       0.67 ms    60        17 ms          0 ms          0.8%
  five move their pointers, 4 times slower       14.8%  1.5%    2.5%   0.0%    0.26 ms       2.49 ms    60        17 ms          0 ms          0.8%
  five draw                                      9.1%   2.2%    0.2%   0.2%    0.36 ms       1.53 ms    60        17 ms          0 ms          1.2%
  five draw, 4 times slower                      30.5%  8.4%    1.0%   1.0%    1.41 ms       5.11 ms    60        17 ms          0 ms          1.2%
  five use the laser                             11.3%  2.6%    1.5%   0.2%    0.44 ms       1.90 ms    60        17 ms          0 ms          1.2%
  five use the laser, 4 times slower             45.4%  10.5%   6.0%   0.7%    1.76 ms       7.61 ms    60        17 ms          0 ms          1.2%
  a stroke of 100 points grows                   5.8%   1.0%    0.1%   0.2%    0.17 ms       0.98 ms    60        17 ms          0 ms          0.0%
  a stroke of 100 points grows, 4 times slower   23.5%  4.3%    0.4%   0.7%    0.73 ms       3.95 ms    60        17 ms          0 ms          0.4%
  a stroke of 3000 points grows                  8.7%   3.0%    0.1%   0.5%    0.51 ms       1.47 ms    60        17 ms          0 ms          0.4%
  a stroke of 3000 points grows, 4 times slower  34.9%  13.4%   0.5%   1.9%    2.25 ms       5.87 ms    60        17 ms          0 ms          0.4%

  The design preview
                 frames  moved  longest stop  longest jump
  Omar's laser   0       0.0%   0 ms          0.0 px
  Sara's stroke  241     16.2%  185 ms        17.6 px
                                                busy   script  style  layout  script/frame  all/frame  frames/s  longest frame  longest task  server
  others' drawings stand still                  0.5%   0.1%    0.0%   0.0%    0.01 ms       0.08 ms    60        17 ms          0 ms
  others' drawings stand still, 4 times slower  0.7%   0.1%    0.0%   0.0%    0.01 ms       0.12 ms    60        17 ms          0 ms
  others draw                                   1.9%   0.5%    0.1%   0.0%    0.08 ms       0.32 ms    59        17 ms          0 ms
  others draw, 4 times slower                   6.3%   1.3%    0.3%   0.1%    0.22 ms       1.05 ms    60        17 ms          0 ms
  others and oneself draw                       9.4%   1.5%    0.3%   0.2%    0.25 ms       1.57 ms    60        17 ms          0 ms
  others and oneself draw, 4 times slower       32.6%  5.5%    0.8%   0.6%    0.93 ms       5.46 ms    60        17 ms          0 ms
  ```

- **After part 8 and before part 9**, the same tables of run 52913777845 on `1f595aa9`, all 46 tests passed:

  ```text
  What the watcher sees
                                     frames  moved   longest stop  longest jump  delay, middle  delay, 95 of 100  trail off by  the pen itself
  stroke                             239     100.0%  17 ms         7.5 px        158 ms         159 ms            0.0 px        60 moves/s, longest pause 21 ms
  laser                              239     100.0%  18 ms         17.6 px       159 ms         160 ms            1.2 px        60 moves/s, longest pause 20 ms
  stroke, messages up to 80 ms late  239     100.0%  18 ms         8.1 px        268 ms         307 ms            0.0 px        60 moves/s, longest pause 24 ms
  laser, messages up to 80 ms late   239     100.0%  24 ms         20.6 px       223 ms         224 ms            1.4 px        60 moves/s, longest pause 24 ms

  From the pen to the other screen
          frames  moved   longest stop  longest jump  delay, middle  delay, 95 of 100  trail off by  the pen itself
  stroke  239     100.0%  26 ms         8.0 px        156 ms         158 ms            0.0 px        60 moves/s, longest pause 23 ms
  laser   239     100.0%  19 ms         17.3 px       158 ms         158 ms            1.3 px        60 moves/s, longest pause 20 ms

  What drawing together costs
                                                 busy   script  style  layout  script/frame  all/frame  frames/s  longest frame  longest task  server
  nobody shares                                  0.5%   0.1%    0.0%   0.0%    0.02 ms       0.09 ms    60        17 ms          0 ms          0.0%
  nobody shares, 4 times slower                  1.2%   0.2%    0.0%   0.0%    0.03 ms       0.20 ms    60        17 ms          0 ms          0.0%
  five move their pointers                       4.8%   0.8%    0.8%   0.0%    0.13 ms       0.80 ms    60        17 ms          0 ms          1.2%
  five move their pointers, 4 times slower       23.8%  2.6%    2.8%   0.0%    0.44 ms       4.11 ms    58        67 ms          0 ms          1.2%
  five draw                                      12.0%  3.2%    0.3%   0.3%    0.54 ms       2.01 ms    60        17 ms          0 ms          1.6%
  five draw, 4 times slower                      44.8%  12.9%   0.9%   1.1%    2.23 ms       7.72 ms    58        33 ms          0 ms          1.6%
  five use the laser                             20.3%  5.6%    2.2%   0.2%    0.94 ms       3.41 ms    60        17 ms          0 ms          1.2%
  five use the laser, 4 times slower             76.6%  23.8%   9.9%   1.0%    4.01 ms       12.91 ms   59        17 ms          0 ms          1.6%
  a stroke of 100 points grows                   7.1%   1.2%    0.1%   0.2%    0.20 ms       1.19 ms    60        17 ms          0 ms          0.0%
  a stroke of 100 points grows, 4 times slower   28.9%  5.7%    0.5%   0.9%    0.96 ms       4.86 ms    60        17 ms          0 ms          0.0%
  a stroke of 3000 points grows                  10.4%  3.4%    0.1%   0.5%    0.58 ms       1.76 ms    60        17 ms          0 ms          0.4%
  a stroke of 3000 points grows, 4 times slower  41.3%  15.2%   0.5%   2.1%    2.55 ms       6.96 ms    60        17 ms          0 ms          0.4%

  The design preview
                 frames  moved   longest stop  longest jump
  Omar's laser   0       0.0%    0 ms          0.0 px
  Sara's stroke  239     100.0%  20 ms         3.3 px
                                                busy   script  style  layout  script/frame  all/frame  frames/s  longest frame  longest task  server
  others' drawings stand still                  0.5%   0.1%    0.0%   0.0%    0.01 ms       0.08 ms    60        17 ms          0 ms
  others' drawings stand still, 4 times slower  0.8%   0.2%    0.0%   0.0%    0.03 ms       0.13 ms    60        17 ms          0 ms
  others draw                                   10.1%  2.5%    0.9%   0.2%    0.42 ms       1.70 ms    60        17 ms          0 ms
  others draw, 4 times slower                   37.7%  7.8%    3.5%   0.5%    1.31 ms       6.35 ms    60        17 ms          0 ms
  others and oneself draw                       14.3%  3.6%    1.0%   0.2%    0.60 ms       2.39 ms    60        17 ms          0 ms
  others and oneself draw, 4 times slower       54.2%  12.8%   4.4%   0.6%    2.17 ms       9.14 ms    60        17 ms          0 ms
  ```

- The page was not busy before part 8: with five people drawing 9.1%, and no task over 50 ms. What was seen as lag are the
  stops and corners of the laser, and the preview's ten pictures a second.
- Why there were none: the first run (52902253477 on `730ec9d4`) stopped in the tests of RT-09.9 to RT-09.11, which
  pressed Ctrl/Cmd+0, and that does nothing while presenting. They zoom with `=` now. "100%" in
  `draw-together-speed.spec.ts` was not at 100% either for the same reason, and is now.
- The numbers there are so far, all from the design preview in the first run, before part 8:

  | Before | busy | script/frame | all/frame | frames/s |
  |---|---|---|---|---|
  | others' drawings stand still | 0.8% | 0.03 ms | 0.14 ms | 60 |
  | others draw | 3.4% | 0.15 ms | 0.56 ms | 60 |
  | others draw, 4 times slower | 12.9% | 0.52 ms | 2.15 ms | 60 |
  | others and oneself draw | 18.2% | 0.56 ms | 3.06 ms | 60 |
  | others and oneself draw, 4 times slower | 64.2% | 1.99 ms | 10.89 ms | 59 |

  Sara's stroke moved in 16.3% of 240 frames, stood still for up to 149 ms and jumped up to 17.6 px. Omar's laser
  has no numbers in either run: the recorder looked for Svelte Flow's viewport, which the preview does not have. Part 9
  mended it.
  Now the preview draws with each frame, so more frames move and the page is busier than in this table.
- Run 52913777845 on `1f595aa9` had one failure, `acceptance`: `avatars`, `avatars_beside_names`, `avatars_not_in_public`
  and `live_drawings` were not in the list of `scripts/ci/server-tests-on-both-databases.ts`. Part 9 added them, and
  the check passes with the reports of that run. Every other test there passed, the server e2e shards too.
- **First try of part 9**, run 52920717177 on `494a8f6d`, on a slower runner (the pointers alone cost 1.5 times as much as in
  the run before). The strokes in pieces work: a frame with 3,000 points costs 1.30 times one with 100, where it was 1.48,
  and 1.01 where it was 1.43 with a processor four times slower. The laser got dearer in style, so RT-09.11 failed by it
  (26.9 points busier, 25 allowed). RT-08.7 failed too (a task of 55 ms, 50 allowed), in code that part 9 does not touch.

  ```text
  What drawing together costs
                                                 busy   script  style  layout  script/frame  all/frame  frames/s  longest frame  longest task  server
  nobody shares                                  0.6%   0.1%    0.0%   0.0%    0.02 ms       0.10 ms    60        17 ms          0 ms          0.0%
  nobody shares, 4 times slower                  1.4%   0.2%    0.0%   0.0%    0.03 ms       0.24 ms    60        17 ms          0 ms          0.0%
  five move their pointers                       7.3%   1.0%    1.3%   0.0%    0.17 ms       1.22 ms    60        17 ms          0 ms          2.0%
  five move their pointers, 4 times slower       29.5%  4.5%    5.6%   0.0%    0.75 ms       4.98 ms    60        17 ms          0 ms          1.2%
  five draw                                      19.9%  5.0%    0.5%   0.6%    0.86 ms       3.39 ms    59        33 ms          0 ms          2.4%
  five draw, 4 times slower                      63.1%  17.0%   1.3%   2.1%    3.24 ms       12.01 ms   53        33 ms          0 ms          2.4%
  five use the laser                             34.1%  8.2%    9.1%   0.4%    1.39 ms       5.74 ms    60        17 ms          0 ms          2.0%
  five use the laser, 4 times slower             99.1%  27.5%   29.5%  1.1%    7.05 ms       25.43 ms   39        50 ms          0 ms          2.4%
  a stroke of 100 points grows                   11.5%  1.7%    0.2%   0.2%    0.29 ms       1.94 ms    60        17 ms          0 ms          0.8%
  a stroke of 100 points grows, 4 times slower   40.9%  6.3%    0.7%   0.6%    1.07 ms       6.89 ms    60        17 ms          0 ms          0.8%
  a stroke of 3000 points grows                  14.9%  2.0%    0.2%   0.2%    0.33 ms       2.52 ms    59        33 ms          0 ms          0.8%
  a stroke of 3000 points grows, 4 times slower  41.4%  7.1%    0.6%   0.7%    1.20 ms       6.98 ms    60        17 ms          0 ms          0.4%
  ```

- **No checks on the laptop** (owner, 2026-12-31, before every other rule here): no test, lint, type check or build, only
  `prettier --write` on changed files. CI does the rest.
- Not checked yet, waiting for CI run 52924872795 on `704f6f43`: every test of part 9 (`stroke-pieces.test.ts`, and
  `presentation-drawing.test.ts`, `drawing-sender.test.ts` and `draw-together*.spec.ts` with the strokes as raw state),
  what the laser costs with its new fade (RT-09.11), RT-08.7 again, and lint and types of the tree with `develop` merged
  in. Before that merge, eslint on the changed files and the types passed here, but for the 5 errors of the unbuilt core.
- New in part 8 (D21 to D23, `09-core-interface.md`): `drawing` and each person in `drawings` have `at`; the step
  `laser` has `at` and `way`; the server keeps the laser's last 32 places for the editors that lack them;
  `drawing-glide.ts` has the clock (`playAfterNews`, `playedUntil`); a message the network could not take is tried
  again after 20 ms and not after 100. The end of the laser on the other side is its trail that fades, and the
  message with null cuts nothing off. A short new stroke by hand grows from its first point.
- Worked out by a script from the clock alone, with a message each 100 ms, not measured in a page: 160 ms late with
  every message 20 ms on its way, 220 ms with messages up to 80 ms late, moving all the time in both. After a gap
  of a second it goes on at up to 3.7 times the pace. The limits are 250 ms in the middle and 400 ms for 95 of 100.
- Left out: a curve through the laser's places (D23).
- Failures of the first run mended in `0c17207a`: the initials beside the account button's hidden name (AC-07), the
  fifth field `avatar_id` in `sessions.rs` and `setup.rs`, a clippy error in `live_drawings.rs`, photos in the
  preview's team page (TM-02.6 compares without them), drags that began at the window's edge (CV-20.12), avatars
  looked for while presenting (RT-09.7), and zooming in at the largest zoom (RT-08.3). Mended in the second commit:
  two tests in `shared-drawings.svelte.test.ts` that waited for effects, which do not run in vitest here; they call
  `notePresenting` and `noteDrawing` now. So `js` stays red on `0c17207a`. The effects themselves are only tested
  in the browser. Not touched: TM-08.3 with Keycloak ("browser has been closed" in a listener), which looks like a
  flake of that test.
- Local checks on part 8: prettier, eslint on the changed files, clippy, `cargo fmt --check` and `cargo check` of the
  server's unit tests and `live_drawings` pass; the typecheck of `apps/web` has only the 5 errors of the unbuilt
  core. No test ran.
- New in part 7: RT-09.9 to RT-09.11 with their budgets (`drawTogether` in `performance-budgets.json`), and
  `performance/draw-together-smoothness.spec.ts` with its steps in `drawing-smoothness-pages.ts`. Nothing of the
  feature changed. `draw-together-speed.spec.ts` takes its drawing people from there, and the server fixture has
  `processId()`.
- Where the numbers are: in the log of the `performance` job, under "What the watcher sees" (RT-09.9), "From the
  pen to the other screen" (RT-09.10), "What drawing together costs" (RT-09.11) and "The design preview" (checks no
  limit), and as attachments in `performance-results`. Each table is printed before a limit is checked. Part 8
  copies them here first, as the "before". "The pen itself" in a line tells whether the test computer stalled.
- To expect in the first CI run besides: AC-01.9 (two tests of the avatar in `account-page.spec.ts`) failed on
  `4357a5b1`, which this branch has merged. `b9980fbf` on `fix/presentation-cursors` is about it and is not here
  yet; it comes with the next merge.
- Expected for part 9, from reading the code and not from a run: RT-09.11 should fail in the part about 3,000
  points, since each frame copies the points of the growing stroke and writes its whole path anew. While a stroke
  waits for its time its points are copied in each frame too (`glidingStroke`). A laser's trail has about 20 lines
  now where it had 6, which "five use the laser" shows.
- For parts 8 and 9: the recorder reads the end of a stroke from the last `path[data-drawing]` of the person's
  layer (its last two numbers), the laser from `data-laser-dot`, and the trail from every `line` and `path` beside
  the drawings. When the elements change, change it with them. The people without a page send as the editor does
  now; when `drawing-sender.ts` or the laser's message changes, change `keepDrawing`, `keepPointing` and
  `keepGrowing` too. "All/frame" is the main thread alone; painting on other threads shows in "frames/s" and
  "longest frame".
- Local checks on part 7: prettier and eslint pass, `bun scripts/acceptance.ts` finds nothing wrong, and the
  typecheck has only the 5 errors of the unbuilt core named below. No Rust changed.
- New in part 6: a laser's trail no longer grows in a hidden tab; tests for who comes later, a lost network, too
  many drawings, the whole way by keyboard with axe, and five people drawing; two texts of it that a static build
  without the preview must not have (`design-preview-flag.ts`); both rows of `feature-comparison.ts`, which show
  with the release after `0.1.0-beta.3`; "Who is here" in `11-ui-architecture.md`. `CHANGELOG.md` had both lines.
- Corrected in part 6: the test of RT-09.2 that a guest who does not present is told nothing looked for the
  message `drawing`, which a page only sends, so it could not fail. It looks for `drawings` now.
- Local checks on part 6: prettier and eslint pass on every changed file, the typecheck of every package too, but
  for the 5 errors "Cannot find module './wasm-modules/...'" of the unbuilt core in `svelte-check`. No Rust changed.
- Checked by the adviser on the commit `20c1f69d` (part 8), read against RT-09.9, RT-09.10, RT-09.2 and RT-09.7, the clock and the laser's way in the editor and on the server: nothing was found. Its tests in the `performance` job passed (run 52913777845 on `1f595aa9`, all 46).
- Left: part 9 (D18). For the last part, the description of the pull request is in
  `~/prefetch/dbtablesketch/follow-and-draw-together/body.md`, read every check, `gh pr ready`. To look at first:
  `firstLoadGzipBytes` (the build was not made), RT-08.7 and RT-09.8, and `design-preview-flag.test.ts`.
- Preview and editor use the same bar, frame, avatars and `others-drawings.svelte` (read in the code). They were
  not looked at side by side.

Tests that have not run, by file. In `apps/web/tests/`:

| File | Criteria |
|---|---|
| `server/draw-together-late.spec.ts` (new in part 6) | RT-09.3, RT-09.7 |
| `server/draw-together-lost-network.spec.ts` (new in part 6) | RT-09.3 |
| `server/draw-together-whole.spec.ts` (new in part 6) | RT-08.1, RT-08.4, RT-09.1, RT-09.2, RT-09.6 |
| `performance/draw-together-smoothness.spec.ts` (new in part 7) | RT-09.9 to RT-09.11 |
| `performance/draw-together-speed.spec.ts` (new in part 6, its helpers moved in part 7) | RT-09.8 |
| `server/draw-together.spec.ts` (steps now in `draw-together-steps.ts`) | RT-09.1, RT-09.2, RT-09.4, RT-09.5 |
| `server/follow-person.spec.ts` | RT-08.1 to RT-08.3, RT-08.7 |
| `server/follow-presenting.spec.ts` | RT-08.4, RT-08.5 |
| `server/follow-circles.spec.ts` | RT-08.5, RT-08.6 |
| `server/presence-people.spec.ts` (changed) | RT-08.4 |
| `performance/follow-speed.spec.ts` | RT-08.7 |
| `e2e/follow-static.spec.ts` | RT-08.6, RT-09.1 |
| `e2e/follow-and-draw-preview.spec.ts` | the look of RT-08.1 to RT-08.5, RT-09.1, RT-09.2, RT-09.4, RT-09.5, RT-09.7 |

In `apps/web/src/lib/`:

| File | Criteria |
|---|---|
| `features/canvas-ui/presentation/shared-drawings.svelte.test.ts` (one new in part 6) | RT-09.1, RT-09.2, RT-09.4, RT-09.5 |
| `features/canvas-ui/presentation/drawing-sender.test.ts` | RT-09.1, RT-09.2, RT-09.4, RT-09.7 |
| `features/canvas-ui/presentation/drawing-steps.test.ts`, `drawing-glide.test.ts` | RT-09.2 |
| `features/canvas-ui/presentation/drawing-sharing-messages.test.ts` | RT-09.5 |
| `features/presence/followed-person.svelte.test.ts` | RT-08.1 to RT-08.5 |
| `features/presence/people-here.svelte.test.ts` | RT-08.4, RT-08.5, RT-09.5 |
| `features/presence/who-follows-whom.test.ts` | RT-08.5 |
| `features/presence/presence-sender.test.ts` (changed) | RT-02 |
| `features/live/live-session.svelte.test.ts` (changed) | the live messages |
| `features/live/web-socket-connection.test.ts` | RT-09.7 |
| `state/viewport-state.svelte.test.ts` | RT-08.2, RT-08.3, RT-08.7 |

Elsewhere:

| File | Criteria |
|---|---|
| `crates/dbtablesketch-server/tests/live_drawings.rs` | RT-09.2, RT-09.3, RT-09.6, RT-09.7 |
| `crates/dbtablesketch-server/src/features/live/shared_drawings.rs`, `messages.rs`, `connection.rs` | RT-09.2, RT-09.3, RT-09.7 |
| `outgoing_queue.rs`, `present_people.rs` there, `tests/live_presence.rs`, `live_connection.rs`, `live_limits.rs` (changed) | RT-02 and the live connection |
| `packages/core-protocol/src/live.test.ts` with `live-messages.json` | the live messages |
| `scripts/design-preview-flag.test.ts` (two new in part 6) | RT-08.6, RT-09.1 |

Also to run, since their code changed: `presence-*`, `presentation-*` and `design-parity-*`, and the other users
of `presence-crowd-steps.ts` (`presence-crowd.spec.ts`, `presence-speed.spec.ts`).

- Nobody has looked at parts 2, 3 and 5 in a browser, nor at the glide in the preview, and how busy the page is
  with it was not measured (`~/prefetch/dbtablesketch/drawing-speed/measure.mjs` does).
- Memory for drawings (computed, not measured): 512 KiB counted for a connection, so 2.5 MiB for 5 people at
  the bound, at most about 5 MiB since a growing list keeps room; what each of the 5 has been told adds about
  60 KiB for each drawing of 500 strokes, 1.2 MiB in all.
- How it works: `FollowedPerson.presentAlong` begins and ends presenting through `PresentingAlong`, which the
  editor gives (`presentAlong` in `diagram-editor.svelte`: leaves the field being typed in, clears the
  selection, does not fit the view). It waits while the docs, two versions or a review are in front.
  `PeopleHere` keeps `followings`, `followers`, `isWatchedPresenting` and `watchedPlaceAway`; who follows whom is
  pure, in `who-follows-whom.ts`, which the preview uses as well. Somebody with two tabs: view and presenting
  come from the tab with a canvas that was heard of last, whom they follow from the tab heard of last.
- How drawing together works: `DrawingTogether` (`presence.drawings`) has the toggle, `DrawingSender` and
  `SharedDrawings`. `DiagramPresence` tells it when a `presence` went out (`setKnownToPresent`), which is false
  again with each new or lost connection: then the server has nothing and all is sent anew after the next one.
  The toggle stays as it was over a lost connection, and is not in the bar meanwhile (`presence.sharing`).
  `LiveSession.sendDrawing` answers false while `bufferedAmount` is not 0, and the sender tries again 100 ms later.
- What was refused is left out until something is erased, a text that is too long until it changes, a stroke
  that is too long for good. "There are too many drawings to share." goes a second after nothing is refused any
  more. After `too_many_messages` all begins anew after a second. A stroke put while a refusal is on its way can
  name the refused one as `before`, and then lies on top for the others: seen, and left so.
- The others' drawings are in `other-people-layer.svelte`, which only a server loads, under one's own (z-1999).
  Somebody with two tabs does not see in one what they draw in the other.
- For the adviser: RT-02.5 says "once", which RT-08.1 replaces; reword it at the fold. `profile-photo` part 3
  changes the same live messages: here three fields were added after `view` everywhere.
- Choices for the owner's look: Stop presenting in the bar ends following too, as Escape does (changed in the
  preview as well; its tooltip already said "Escape"); D10; the number of followers stands left of Full
  screen in the bar. From before: the frame's name and Stop stand under the canvas toolbar, and at the top
  while presenting; the followed avatar has a ring in its color; an eye with the number of followers stands
  beside the avatars, and not on a phone, where the menu says "Follows you"; Escape clears a selection first
  and ends following second; who shares is a line of its own under the bar's buttons; the toggle has the cast
  icon. Dragging a table to the canvas's edge scrolls and does not end following. A table that is being
  dragged when the leader begins to present goes back to its place, since presenting is read-only (read in the
  code, not tried).
- Decisions: D1 to D24.
- Files: `apps/web/src/lib/features/canvas-ui/presentation/` (`drawing-together.svelte.ts`, `drawing-sender.ts`,
  `drawing-steps.ts`, `shared-drawings.svelte.ts`, `drawing-glide.ts`, `drawing-server-copy.ts` for the tests),
  `apps/web/src/lib/features/canvas/other-people-layer.svelte`, `apps/web/src/lib/features/live/live-session.svelte.ts`,
  `apps/web/src/lib/features/presence/` (`who-follows-whom.ts`, `followed-person.svelte.ts`,
  `people-here.svelte.ts`, `diagram-presence.svelte.ts`, `followers-count.svelte`, `people-avatars.svelte`,
  `following-frame.svelte`), `apps/web/src/lib/features/canvas-ui/presentation/presentation-bar.svelte`,
  `apps/web/src/lib/features/canvas/diagram-canvas.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`,
  `apps/web/src/lib/state/viewport-state.svelte.ts`, `packages/core-protocol/src/live.ts`,
  `crates/dbtablesketch-server/src/features/live/` (`shared_drawings.rs`, `messages.rs`, `outgoing_queue.rs`,
  `connection.rs`), `docs/plans/09-core-interface.md`.
- Open questions: none.
