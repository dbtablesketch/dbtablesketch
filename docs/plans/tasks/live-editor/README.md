# live-editor Every diagram on a server is live (#173)

Server mode only (decision D26). The server orders live changes (`archive/live-server/`) and keeps the code of a diagram (`live-code`), and the core has the editor's half of both; no editor connects yet. This task connects it: changes are saved as they are made and seen by everybody, conflicts have a notice, a lost connection loses nothing. Avatars, cursors and selections are the next task, `presence`. It covers RT-01, RT-04 to RT-07 in `docs/plans/acceptance/05-sharing-teams.md` as far as they are not ticked. It is one task because an editor that is live but does not save, or not in Code mode, must not reach `develop`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-editor part N from docs/plans/tasks/live-editor/README.md.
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
| Worktree | `worktrees/live-editor` | 2026-12-28 |
| Branch | `feat/live-editor` from `origin/develop` at `3485b077`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#173] summary` | 2026-12-28 |
| Pull request | #1213 (draft; part 10 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #173 (RT-01), with #1053 (RT-04), #1054 (RT-05), #1055 (RT-06) and #1056 (RT-07); part sub-issues #1203 to #1212 (label `part`) | 2026-12-28 |
| Criteria | RT-01.2 to RT-01.6, RT-01.8, RT-01.9, RT-04.2 to RT-04.6 (RT-04.4 but for a provider's session), RT-04.8, RT-05.1, RT-05.5 (but for RT-07.6's version), RT-05.6, RT-06.1, RT-06.2, RT-06.5, and the Playwright halves of RT-06.3 and RT-06.4, RT-07.1, RT-07.2, RT-07.5, RT-07.7, RT-07.8 (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/live-editor`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#173] merge develop into feat/live-editor"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/live-editor/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Static mode, `/draw` and the shared view change in nothing: no request, no file, no byte in their first load, and `core.wasm` stays as it is.
- The UI never touches the document: the core worker answers `live.receive`, and state follows from its events, as for one's own changes.
- What a person typed, drew or dragged is never thrown away in silence: it is applied, waits, or is named in a notice with a way to keep it.
- People are named by name only, never by email or team, in messages, notices and tests alike. A deleted account is "Deleted account".
- The canvas looks and behaves as `/d/online-shop` does; a new notice or status text goes into the design preview first, for the owner's look, and existing texts of criteria are taken word for word.
- New end-to-end tests are in spec files of their own (`apps/web/tests/server/live-<feature>.spec.ts`) with shared steps in `live-steps.ts`; two people are two browser contexts with two accounts. A test waits for what is on the screen or for a message, never for a time.
- A Rust test file that is new goes into `databaseTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`; time comes from the `Clock` port and the upkeep's rounds, in the browser from an injected clock and timer.
- Another task may run beside this one on the server: leave `features/discussions/`, `features/email/` and `features/notifications/` alone. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- `diagram-editor.svelte` (2,488 lines) and the storage controller (1,348) do not grow by what can stand in a file of its own: live state is in `apps/web/src/lib/features/live/`.
- All JavaScript of the app was at 999,945 of 1,000,000 bytes gzip before this task (`performance-budgets.json`): the first part that adds to it raises that budget by what the task needs, as little as possible, with the measured number in the `$comment` and in Handoff. The first load's budget stays, so live editing loads only with a diagram on a server.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-a-core-that-is-live.md` | opus | #1203 | The module, the protocol's types and the core client's three requests |
| 2 | `part-02-the-connection.md` | opus | #1204 | `LiveConnection`: joining, sending, receiving and coming back, against a fake socket (RT-04.5's times) |
| 3 | `part-03-saving-as-made.md` | opus | #1205 | The editor is live: no `PUT`, the save status, the settings, tagging (RT-07.1, RT-07.2, RT-07.5) |
| 4 | `part-04-nobody-is-disturbed.md` | opus | #1206 | Incoming changes while one types, drags, selects or looks (RT-01.8, RT-05.1, RT-05.6) |
| 5 | `part-05-conflicts-have-a-notice.md` | opus | #1207 | What was replaced, refused or taken along, by name (RT-01.3 to RT-01.6, RT-05.5) |
| 6 | `part-06-levels-and-sessions.md` | opus | #1208 | Access and sessions that change while connected, and the docs that follow (RT-04.2 to RT-04.4) |
| 7 | `part-07-offline-and-back.md` | opus | #1209 | Waiting changes, coming back, a day away, a server that restarts (RT-04.5, RT-04.6, RT-04.8) |
| 8 | `part-08-code-with-several-people.md` | opus | #1210 | Typed code over the connection (RT-06.1 to RT-06.5) |
| 9 | `part-09-without-a-connection.md` | opus | #1211 | Saving where a proxy blocks sockets, one upload of the pictures, old diagrams (RT-07.7, RT-07.8) |
| 10 | `part-10-fast-and-ready.md` | opus | #1212 | The times of RT-01.2 and RT-01.9, the whole pass, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 A core that is live (2026-12-28)
- [x] Part 2 The connection (2026-12-28; its tests have not run yet)
- [x] Part 3 Changes are saved as they are made (2026-12-28; its tests have not run yet)
- [x] Part 4 Nobody's work is disturbed (2026-12-28; its tests have not run yet)
- [ ] Part 5 Conflicts have a notice
- [ ] Part 6 Levels and sessions
- [ ] Part 7 Offline and back
- [ ] Part 8 Code with several people
- [ ] Part 9 Without a connection, and pictures
- [ ] Part 10 Fast enough, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/live-editor`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the server build has a fifth WebAssembly module, `live-core`, the core with the feature `live`, in place of `core.wasm`; the static build keeps `core.wasm` as it is. Reason: `core.wasm` has 1.3 kB left in its budget, and static mode would carry code it can never run. Part 1 measures both; if the difference is under 10 kB gzip the part may use one module for both and say so here.
- D3 (2026-12-28, adviser): a `batch` message carries `user_name` beside `user_id`, read when it is told, and the editor remembers the names it has met. Reason: notices name people, `people` comes only with `presence`, and somebody who made a change may be gone by then.
- D4 (2026-12-28, adviser): the live connection is an adapter on the main thread, behind an interface with a fake for tests; the core worker has no socket. Reason: `09-core-interface.md`.
- D5 (2026-12-28, adviser): whether an editor is live is one state (`connecting`, `live`, `offline`, `unavailable`, `ended`) that the save status, the settings and the storage controller read; nobody else asks the socket. Reason: RT-07.7 needs the way of saving of today, unchanged, in the state `unavailable`.
- D6 (2026-12-28, adviser): what waits is also kept in the browser's recovery draft of that diagram and account. Reason: a crashed tab must not lose more than today (PG-08.3), and code with errors is nowhere else (RT-06.2).
- D7 (2026-12-28, part 1): two modules, as D2 plans: `live-core.wasm` is 538,906 bytes gzip and `core.wasm` 470,705, so live editing is 68,201 more, far over the 10 kB of D2. The build for a server has `live-core.wasm` alone and the static build `core.wasm` alone: an alias of `vite.config.ts` puts `built-live-core.ts` in the place of `built-core.ts`. Reason: no code asks for the mode, and neither build can have the other's module.
- D8 (2026-12-28, part 1): `REQUEST_TYPES` of the Rust core stays without the three requests, and `hello` of a core with `live` names them beside it; `requestTypes` in TypeScript has them. Reason: `core.wasm` stays as it is and answers `invalid_request` to them; the TypeScript core answers `unsupported`.
- D9 (2026-12-28, part 1): the messages on the socket are written by hand in `live.ts` and held to the server by shared examples, `packages/core-protocol/fixtures/live-messages.json`, which a test on each side reads. Reason: they are the server's types, which `ts-rs` does not generate.
- D10 (2026-12-28, part 2): the editor closes the connection when the diagram has to be loaded again, loads, and joins over a new one, though the server would take a second `join` on the first. Reason: messages of before the reload cannot be told from those after it on one connection.
- D11 (2026-12-28, part 2): a batch that is too long for the server is taken out by the editor itself, with a `refused` of its own to the core: after 1009, or when the network was lost three times with the same batch of at least 349,525 characters (1 MiB at three bytes each) on its way. Reason: sent again it closes every connection, and the browser may tell a lost network in place of 1009. It is told as any refused change, so it is not lost in silence; a very bad network can bring it about for a large import too.
- D12 (2026-12-28, part 2): after 1008 the state is `unavailable`, and a try counts as failed (RT-07.7) until the server has answered `joined`, not only until the socket opened. Reason: the same message would close the next connection too, and some proxies let the handshake through and nothing after it.
- D13 (2026-12-28, part 2): the wait goes back to 1 second once a connection has joined with nothing waiting, or an own batch was confirmed. Reason: a batch that makes the server fail would else be sent every second for ever.
- D14 (2026-12-28, part 2): the missing batches after `join` are read from the database, never from the server's memory. Reason: their `user_name` has to be the name of now, and null for a deleted account.
- D15 (2026-12-28, part 3): the budget of all JavaScript goes from 1,000,000 to 1,010,000 bytes: the static app is 1,000,815 with this part (999,945 before the task). What it has more is the storage controller's half and the preview's text; `live-saving` and all behind it are in the server's build alone.
- D16 (2026-12-28, part 3): the storage controller knows live editing by a port, `LiveSavingPort`, that is loaded with the first diagram. While it is in use (every state but `unavailable`) the controller sends no `PUT`, in `offline` and `ended` too. Reason: in those two a `PUT` would fail as well, or store what waits a second time.
- D17 (2026-12-28, part 3): a diagram that was stored whole (new from a file, or a restored draft) becomes live without being loaded, by `live.start` on the open document, and only when nothing changed since the save; else after the next one. Reason: loading it would drop the undo steps, and a change in between would never be sent.
- D18 (2026-12-28, part 3): after a crash of the core a live diagram is loaded from the server, unless changes waited: then the recovery draft is opened and saved whole over the revision it was made of. Reason: the bytes opened at first are older than the server's, and an older revision asks instead of overwriting others.
- D19 (2026-12-28, part 4): a field of the panels and the canvas shows its value by `shownText` and not by `value=`: what is typed stays, and a field nobody typed in follows, also with the focus. Reason: Svelte writes a new value over what is typed, and a field that saves on leaving put the older value back.
- D20 (2026-12-28, part 4): the notice about a deleted object comes only when it was selected, open in the Tables list or held, one for a change, and names the kind; several selected ones are counted. What was typed about it is in the notice with Copy text, and the notice stays until it is closed. Reason: nothing typed goes in silence, and a big delete must not fill the screen.
- D21 (2026-12-28, part 4): when the core's change came while an own one was on its way, the notice comes only if the message names the object. Reason: the core's `changed` does not say whose it is, and naming the wrong person is worse than no notice.

## Handoff

- Done: part 4. Somebody else's change disturbs nobody.
  - `features/canvas-ui/shown-text.svelte.ts` has `shownText` (D19), `takeTypedText` (what is typed about deleted objects, found by the `data-` names around the field) and `keepFocusInside` (a row that moves while one types in it). A new field that shows a value of the diagram uses `shownText`. The type picker has rules of its own: it saves only a type that was typed or picked.
  - `features/live/removed-objects.ts` finds what was open (`note`, called by the editor before its states follow a change) and names who deleted it (`tell`, called by `LiveSaving` for each batch); `removal-notice.ts` shows it (D20, D21).
  - In `canvas-view.svelte` a held object that is gone leaves the drag; when the pointer held it, the drag ends and what moved with it is saved where it is. Rows and folders of the Tables list land beside the same neighbour when the list changed during the drag.
  - A live diagram that is loaded again keeps the selection that is still there; Restore, an import and a `PUT` of others never took it.
  - The design preview has the notices with `?show=deleted-by-others`, for the owner's look. New words: the sentences for each kind, "You were typing: ..." and "Copy text".
- CI on part 3 (`91b45e2c`), read to its end before this part's first push: all `e2e` shards, `performance` and `rust` on Linux passed, and so did every test of `live-saving.spec.ts`. `js` had one failed test and `server e2e` 11. Mended in a commit of its own, with tests:
  - Typed code changed no diagram in the app of a server, live or in the playground: `dbml.wasm`, which both cores share, did not write the `created_ids` that a core with `live` needs, and the reading was dropped. It always writes them now; `core.wasm` leaves them out.
  - Without a live connection the second whole save was refused with 409: each change put the revision back to the one of before the first save.
  - A file of a newer version, which is only looked at, opened a connection.
  - `access-read-only` waits for the stored change in place of a `PUT`. The test of `sharing-whole` with two tabs runs without a live connection: **while live, a diagram made public or private in another tab is not noticed until it is loaded again** (badge, link and share image), since that came with the answer of a `PUT`. For part 6, with a live test.
- CI on this part's commit is open. Not run yet: `shown-text.svelte.test.ts`, `removed-objects.test.ts`, the new tests of `row-reorder-drag.test.ts`, `live_undo_tests.rs` (RT-05.6 on two live editors with 40 seeds, and over a lost connection), `live-nobody-disturbed.spec.ts` (9 tests) and `live-undo.spec.ts` (4 tests, with Restore for one person and for two). Not measured here: the WebAssembly modules with the mended reader (`dbml.wasm` was 401,357 of 406,600 bytes; `wasm-bindgen` is not on this laptop). Run here: `bun run check`, clippy with each set of features, the static build with its sizes (all JavaScript 1,002,319 of 1,010,000 bytes; the first load 176,381 of 190,000) and the server build.
- CI on part 4 (`79241d03`), read to its end before this part's first push. Passed: all `e2e` shards, `js`, `rust` on Linux and Windows, both databases, and `dbml.wasm` with 401,810 of 406,600 bytes (`live-core.wasm` 539,015 of 600,000). `acceptance` was skipped, since a job before it failed. `performance` failed once with PF-01.5 (51 ms in place of 50), the known flake of a slow runner. `server e2e` had 3 failed tests of 456, mended in a commit of its own:
  - Somebody else's new diagram name, database, line notation and comment setting did not show until one's own next change: `CoreSession` read them after own changes only.
  - Two tests looked for the selected tables without opening the Inspector.
- For part 5: a refused change is still told to nobody (`not_applied` of `onReceived` ends in `LiveSaving.#received`). `personOf` in `removed-objects.ts` gives the name for a notice. A line or a new relationship that is dragged while its table is deleted ends with the core's refusal, or with nothing, and not with a sentence of its own.
- For part 6: who can look at the diagram has to be told while live (see CI on part 3). `access` of the session is not read by the editor yet. A person who is lowered while live can still type, and the core refuses it.
- For part 7: the restored draft goes the way of before (saved whole, with the conflict question). A draft written while live is dropped once everything is confirmed. Save without a network answers with the `offline` problem and its toast.
- For part 8: typed code reached no diagram before this part, so `code-mode-whole.spec.ts` has never passed over the connection; look at it first. Typed code that was not sent when the diagram is loaded again is not counted as waiting (`#loadAgain` asks the core only).
- For part 9: thumbnail and share image go out after each confirmation of one's own changes, as after a save before; the share image has no wait of its own.
- Server specs without a live connection (`refuseLiveConnections`): `diagrams-saving`, `diagrams-save-status`, `diagrams-conflicts`, `diagrams-leaving`, `diagrams-size-bound`, `diagram-settings`, `access-lowered`, `version-page`, `version-restore`, `version-compare`, `version-compare-sides`, two tests of `version-tagging` and NV-08.3 of `diagrams-switching`. Parts 5 to 7 give their cases a live test of their own; Restore has it in `live-undo.spec.ts`.
- Checked by the adviser on its code is read and nothing was found; three real bugs of part 3 were found by the first whole CI run and mended
- Left: parts 5 to 10.
- Decisions: D19 to D21.
- Files: the ones above, the fields in `features/tables-panel/`, `features/inspector/` and `features/canvas-ui/`, `diagram-editor.svelte`, `core-session.svelte.ts` (`isOwnChangePending`), `i18n/live-messages.ts`, `CHANGELOG.md`.
- Open questions: none.
