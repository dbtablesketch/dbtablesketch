# follow-and-draw-together Follow a person, and draw together (#1446)

Task B14 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, on a server alone. After it somebody can lead others through a diagram, and people who present the same diagram can draw for each other.

The work is six parts. Run each one in its own new session so the context stays small.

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
| Pull request | none yet, see Local only below | 2026-12-31 |
| CI | every part | 2026-12-31 |
| Issues | #1446 (RT-08), #1447 (RT-09); part sub-issues #1453 to #1458 (label `part`) | 2026-12-31 |
| Criteria | RT-08.1 to RT-08.7, RT-09.1 to RT-09.8 (tests name them; the adviser ticks them at the fold) | 2026-12-31 |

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
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends.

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

## Status

- [x] Plan drafted 2026-12-31.
- [x] Part 1 In the design preview (2026-12-31, committed locally; its tests have not run)
- [ ] Part 2 Follow the view
- [ ] Part 3 Presenting, and who follows whom
- [ ] Part 4 Drawings on the server
- [ ] Part 5 Drawing together
- [ ] Part 6 Late, lost, fast, and ready

## Decisions

- D1 (2026-12-31, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/follow-and-draw-together`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-31, adviser): `presence` gets `is_presenting` and `following`, the `user_id` of the followed person or null, which the server passes on without judging them. Reason: D39, the follower's editor does the work.
- D3 (2026-12-31, adviser): a circle that two clicks at the same moment make is ended by whoever of it joined last. Reason: every editor sees the same order in `people`, so exactly one stops, without a question to the server.
- D4 (2026-12-31, adviser): drawings are messages of their own, `drawing`, with steps: put a stroke before another or last, add points to one, move one, remove some, the laser, and the toggle. The server keeps the result for each connection. Reason: a long stroke sent whole ten times a second grows with its square, and undo can bring a stroke back below others.
- D5 (2026-12-31, adviser): what is new of the drawings is noted for each receiver and written when it is due, as presence is, and not queued. Reason: a slow editor must get the newest state, and must not lose its connection by it (RT-04.10).
- D6 (2026-12-31, adviser): only connections whose `is_presenting` is true are told of drawings. Reason: RT-09.2, and nobody else pays for them.
- D7 (2026-12-31, adviser, asked by part 1): whoever presents sees the number of their followers in the presentation bar, with the names in its tooltip, as in the top bar. Reason: a leader who presents is the one who most needs to know, and the top bar is not there then. Part 3 builds it, in the preview first.

## Handoff

- Done: part 1, committed locally, not pushed. `/d/online-shop?show=following` follows Sara, one of eight,
  and moves the canvas with her; Lina and Bea follow you, Gus follows Lina, Finn is in the code and Cleo in
  the docs. `?show=drawing-together` presents while Sara draws, Omar has the laser and Lina comes and goes;
  `&following` puts the frame around it; `&still` stops both. Looked at in a local browser in light and
  dark, wide and on a phone (pictures in `~/prefetch/dbtablesketch/follow-and-draw-together/pictures/`),
  and Stop, Escape, a click, Enter, the zoom button, the toggle, Clear all and the eleventh drawing tried
  there by hand.
- Not run, no CI: `apps/web/tests/e2e/follow-and-draw-preview.spec.ts` (with axe and the pictures),
  `drawing-sharing-messages.test.ts`, and the tests that were there: `presence-preview`, `presentation-*`
  and `design-parity-*` cover the avatars, the bar and the layer this part changed. `bun run check`:
  prettier and eslint pass; `svelte-check` has 5 errors, all "Cannot find module './wasm-modules/...'",
  since the Rust core is not built in this worktree.
- Checked by the adviser on the commit `5bebb900` read against RT-08.1, RT-08.3, RT-08.5, RT-09.1, RT-09.2 and RT-09.5, nothing found; no test of it has run.
- Left: parts 2 to 6.
- For part 2: `PeopleAvatars` follows once `onFollow` is given (`onStopFollowing`, `followedUserId`,
  `whyNotFollowed`, `followers`); `onShowPerson` stays for the old way. `FollowingFrame` takes
  `whereTheyAre: "code" | "docs" | null` and `isBelowToolbar`; it comes from `loadPresenceViews`. In
  `preview-canvas.svelte` `onOwnMove` is called wherever a person moves the canvas themselves, a list to
  compare the editor with. "Follow <name>" in the command palette and the message when the person leaves
  are in neither the preview nor the editor yet.
- For part 3: `followsYouThrough(name)` is the reason around a third person. The number of followers is in
  the top bar, which is not there while presenting, so a leader who presents does not see it (question below).
- For part 5: the bar's `sharing` and the types `DrawingSharing` and `PersonDrawings` are in
  `drawing-sharing.ts`; the toggle, `DrawingSharers` and `OthersDrawings` come from `loadSharingViews`, so
  they are not in the first load. `drawn-strokes.svelte` and `laser-trail.svelte` were taken out of
  `presentation-layer.svelte` and draw for both. Hide the pointer of whoever shares, as the preview does:
  their pen or laser is where they are. `now` has to run on while a laser of the others fades.
- Choices for the owner's look: the frame's name and Stop stand under the canvas toolbar, and at the top
  while presenting; the followed avatar has a ring in its color; an eye with the number of followers
  stands beside the avatars, and not on a phone, where the menu says "Follows you"; Escape clears a
  selection first and ends following second; who shares is a line of its own under the bar's buttons; the
  toggle has the cast icon.
- Decisions: D1 to D6.
- Files: `apps/web/src/lib/features/presence/` (`following-frame.svelte`, `people-avatars.svelte`,
  `presence-messages.ts`), `apps/web/src/lib/features/canvas-ui/presentation/`,
  `apps/web/src/lib/features/design-preview/` (`preview-following.ts`, `preview-others-drawings.ts`,
  `preview-editor.svelte`, `canvas/preview-canvas.svelte`).
- Open questions: none (D7).
