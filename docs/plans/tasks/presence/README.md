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
- [ ] Part 2 People in the preview
- [ ] Part 3 On the canvas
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

## Handoff

- Done: part 1. The server sends `presence` with `people` and `left`, and everybody in `joined.people`; positions are held in `features/live/present_people.rs` and written from `outgoing_queue.rs`, at most every 50 ms and only when no batch waits. `cargo clippy`, `cargo fmt --check`, prettier and eslint pass.
- Not run yet: every test. CI on part 1's commit is open; part 2 reads it first. New: `tests/live_presence.rs` (6 tests), unit tests in `present_people.rs` and `outgoing_queue.rs`, the shared examples in `messages.rs` and `live.test.ts`. Changed: `LiveClient::receive` passes over `presence` (`receive_any` does not), so the other live tests should hold.
- `bun run check` ends locally with 5 type errors about `wasm-modules/`, which are not built in this worktree; nothing else.
- Checked by the adviser on part 1 read (who is there behind a small lock of its own, positions beside the queue of batches, bounds of the message, names and guests read again), nothing to change; its CI still ran
- Left: parts 2 to 5. The app ignores `presence` so far, and no changelog line is there yet: part 3 adds it, when people see something.
- For part 2: the shape of a person is `LivePresentPerson` in `packages/core-protocol/src/live.ts` (`LivePosition` for the position).
- For part 3: take `left` before `people`; filter out the own `connection_id`; send the position again after every `joined`, since joining again starts with an empty one; send at most about 400 ids, since more than 16 KiB closes the connection with 1009; the message is `LivePresenceMessage`, a missing field closes with 1008. Somebody reading the docs is here too, with no `view`. `live-session.svelte.ts` reads messages in one line behind the core's work: presence should not wait there.
- Decisions: D1 to D10.
- Files: `crates/dbtablesketch-server/src/features/live/` (`present_people.rs`, `messages.rs`, `outgoing_queue.rs`, `connection.rs`, `service.rs`, `live_diagram.rs`), `AccessRepository::find_person`, `packages/core-protocol/`, `docs/plans/09-core-interface.md`.
- Open questions: none.
