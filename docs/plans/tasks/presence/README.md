# presence Who is here (#174)

Server mode only (decision D26). Everybody who has a diagram open sees who else has: avatars in the top bar, pointers and selections on the canvas and in the code, and the names in Restore's question. The connection is there since `live-server`, the editor on it since `live-editor` (`docs/plans/archive/live-editor/README.md`); the server reads `presence` messages today and drops them, and `joined.people` is empty.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue presence part N from docs/plans/tasks/presence/README.md.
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
| Worktree | `worktrees/presence` | 2026-12-28 |
| Branch | `feat/presence` from `origin/develop` at `bb9b668a`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#174] summary` | 2026-12-28 |
| Pull request | #1243 (draft; part 5 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #174 (RT-02), with #1056 (RT-07.6); part sub-issues #1238 to #1242 (label `part`) | 2026-12-28 |
| Criteria | RT-02.1 to RT-02.9 and RT-07.6, and RT-05.5's version for Restore (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/presence`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#174] merge develop into feat/presence"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/presence/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The design preview (`/d/online-shop`) shows each new look first and is built from the same components in `features/presence/`, which take props and know no connection. Never change what the preview had before.
- Presence is stored nowhere: no table, no log line, no undo step, no browser storage. Of a person only the name, the level, whether they are a guest, and ids are sent, never an email or a team's name.
- Presence never holds up or drops a batch, and a batch never waits for it.
- The static build has no file of it: the code is reached through a loader guarded by `__APP_MODE__ === "server"`, as `features/live/load-live-saving.ts` is. The design preview's half is behind `__HAS_DESIGN_PREVIEW__`.
- A pointer that moves redraws one element by `transform` and nothing else: no change of the light index, of Svelte Flow's nodes or of the tables.
- Server e2e tests go in small files `apps/web/tests/server/presence-<topic>.spec.ts` with their steps in `presence-steps.ts`; each opens its own pages and diagram.
- `discussions-panel` may run beside this one: leave `features/discussions/`, the right panel and `commands/shortcuts.ts` alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-server-tells.md` | opus | #1238 | People and positions sent on, at most 20 a second, stored nowhere (the Rust half of RT-02.6 to RT-02.8) |
| 2 | `part-02-people-in-the-preview.md` | opus | #1239 | Avatars, pointers, outlines and the colors, first in the design preview (the look of RT-02.1 to RT-02.3 and RT-02.9) |
| 3 | `part-03-on-the-canvas.md` | opus | #1240 | The real editor sends and shows people, pointers and selections (RT-02.1 to RT-02.3, RT-02.5, RT-02.8) |
| 4 | `part-04-in-the-code-and-restore.md` | opus | #1241 | Cursors in the text, Show other cursors, and who is here in Restore's question (RT-02.4, the switch of RT-02.9, RT-07.6) |
| 5 | `part-05-twenty-people-and-ready.md` | opus | #1242 | The speed with 20 people, privacy, public pages, and the pull request ready (RT-02.6 to RT-02.9) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 The server tells who is here (2026-12-28; its tests have only run in CI, see Handoff)
- [x] Part 2 People in the preview (2026-12-28; its tests have only run in CI, see Handoff)
- [x] Part 3 On the canvas (2026-12-28; its tests have only run in CI, see Handoff)
- [ ] Part 4 In the code, and Restore
- [ ] Part 5 Twenty people, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/presence`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the server tells one message, `presence`, with `people` (every connection that came or changed, whole) and `left` (connection ids), and `joined.people` has everybody at that moment in the same shape. The message `people` of `09-core-interface.md` is left out. Reason: one shape and one order; somebody who comes and moves in one beat is one entry.
- D3 (2026-12-28, adviser): the server names no color. The editor gives each person one of the tokens by their place in the order of joining, the same for all their tabs. Reason: a color is a matter of the theme, and the server has no tokens.
- D4 (2026-12-28, adviser): presence goes beside the queue of batches: a connection has one place for what is new, which a later one takes over, and it is written at most every 50 ms. Reason: RT-02.7 wants old positions dropped and never batches, and a slow reader must not be closed for the pointers of others.
- D5 (2026-12-28, adviser): a person's name and level are read when they join and when the server says their level is new; a changed name is seen after the next join. Reason: nothing is asked of the database for a pointer.
- D6 (2026-12-28, adviser): the version's name goes along in the operation `document.replace` as an optional `restored_version`, a text of the length a version's name may have, which running it ignores. Reason: the batch is stored and sent to who comes back later, so the sentence of RT-07.6 is right for them too; whoever may edit may write any text anyway.
- D7 (2026-12-28, adviser): somebody who only watches and never moved a pointer is there too, and a tab in the background stays. Reason: D26, nobody watches unseen.
- D8 (2026-12-28, part 1): `joined.people` has the joining connection too, as the last one. Reason: D3 gives colors by the order of joining, and only a list with everybody in it is the same for all. What follows never has one's own.
- D9 (2026-12-28, part 1): `presence` from the editor has a field `code_revision`, the revision of the text its `code_selection` is placed in, null exactly when that is. Reason: only the editor knows it; the server would have to guess.
- D10 (2026-12-28, part 1): name and guest are read again with every change of access the server is told of, not only when the level is new (D5). Reason: a guest who joins the team with the same level is no guest any more.
- D11 (2026-12-28, part 2): the budget of all JavaScript is 1,040,000 bytes, raised once for the whole plan: 1,034,560 measured here with the modules of `develop`, 5.3 KB more than before, so about 5,400 are left for parts 3 to 5. Reason: the preview is in the static build. When `discussions-panel` raises it too, whoever merges second adds the two up.
- D12 (2026-12-28, part 2): the avatars become one "n here" button below 1,280 px, and below 1,440 px when more than three others are here; under 640 px the button shows the number alone and is still named "n here". Reason: measured, the diagram's name keeps its whole width that way; at 360 px the words do not fit.
- D13 (2026-12-28, part 2): one object shows the outlines and names of at most three people, then "+n". Reason: twenty people may select one table.
- D14 (2026-12-28, part 3): of a selection too large for one message the first ids are told, at most 15,000 bytes of them (about 380 ids of the usual length) and never more than 1,000. Reason: the server closes a connection that sends more than 16 KiB, and it is only an outline.
- D15 (2026-12-28, part 3): a column is told together with its table, and whoever draws the row leaves out that person's outline of the table. Reason: a table that shows names alone, or lies in the light index only, does not say which columns it has, and this way its outline needs no search.
- D16 (2026-12-28, part 3): the places come from what the canvas draws (Svelte Flow's nodes and the lines), in one pass when they or the selections change, and from the light index only while tables are rectangles. Reason: the nodes are already only those near the view, and they follow a drag.
- D17 (2026-12-28, part 3): an avatar whose person has no canvas in front of them (Code, the docs, a version compared) stays reachable by Tab, is `aria-disabled` and says "Not at the canvas now"; the preview shows it on Finn and Cleo of `?show=many-people`.

## Handoff

- Done: part 3. The real editor sends the pointer, the selection and the view, and shows the others: avatars, pointers, outlines, and a click on an avatar goes to what that person sees. `bun run check` parts (format, lint, types), clippy and both builds pass here; nothing was looked at in a browser, since no server ran on this Mac.
- Not run yet: the tests of this part: `people-here.svelte.test.ts`, `presence-sender.test.ts`, `other-selection-places.test.ts`, RT-02 in `live-session.svelte.test.ts`, RT-02.5 in `viewport-state.svelte.test.ts` and `presence-preview.spec.ts`, and `tests/server/presence-people.spec.ts` and `presence-canvas.spec.ts` (10 tests, on CI's `server e2e`).
- CI: on part 2's commit `aaad9ef5` three things had failed when this was pushed, all fixed in one commit of their own: CodeQL (a loop variable named `secret` in a message of `live_presence.rs`), axe in `presence-preview.spec.ts` (visible initials that were not in the `aria-label`; avatars and menu items are now named by their content) and the shutdown test in `binary.rs` (it took a `presence` for a batch). There `live_presence.rs` passed whole on PostgreSQL, and so did every other e2e shard; `server e2e` and `rust` (Linux, Windows) had no result, and this push cancels them. CI on part 3's commit is open: part 4 reads it there first.
- Checked by the adviser on the sender, the people here, the layer, the places and the wiring read; two points for part 4 in its facts; its CI had only just begun
- Left: parts 4 and 5.
- For part 4: `DiagramPresence` (`presence/diagram-presence.svelte.ts`) is the one object the editor has, `presence` in `diagram-editor.svelte`. `#readPosition` sends `code_selection` and `code_revision` as null: fill them there, and call `noteChange` of the sender when the cursor in the text moves (the effect in the constructor does it for the rest). `PeopleHere` (`others`) needs a list of the text cursors beside `pointers`, kept apart in the same way, so a pointer wakes no editor. Restore's names are `others.people`.
- For part 4: Show other cursors has to hide `OtherPointers` in `canvas/other-people-layer.svelte`, which only a server has.
- For part 5: with all of a large diagram selected every table near the view gets an outline and a name; at a low zoom these are up to about 380 names of one size. Measure that too. Nothing outlines a line while the tables are rectangles (below 15% with 500 in view), since there are no lines with a route then.
- Size: 1,035,250 bytes of JavaScript of 1,040,000 (690 more than before), so about 4,700 are left for parts 4 and 5. The live half is in the server's build alone.
- Colors follow the order of joining (D3), so when somebody who came earlier leaves, the later ones change color.
- Decisions: D1 to D17.
- Files: `apps/web/src/lib/features/presence/`, `canvas/other-people-layer.svelte`, `canvas/other-selection-places.ts`, `canvas/load-other-people-layer.ts`, `canvas/canvas-view.svelte`, `live/live-session.svelte.ts`, `live/live-saving.svelte.ts`, `shell/diagram-editor.svelte`, `state/viewport-state.svelte.ts`, `tests/server/presence-steps.ts` and `guest-steps.ts`.
- Open questions: none.
