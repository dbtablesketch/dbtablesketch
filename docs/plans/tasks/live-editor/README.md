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
- [x] Part 5 Conflicts have a notice (2026-12-28; its tests have not run yet)
- [x] Part 6 Levels and sessions (2026-12-28; its tests have not run yet, and two tests of part 4 still fail, see Handoff)
- [ ] Part 7 Offline and back (under way; the diagnosis of the selection is in a commit that is taken back)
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
- D22 (2026-12-28, part 5): the core puts names and both values to the ids of `replaced`, and says what was deleted, in its answer to `live.receive` (`told_objects.rs`, only in `live-core`). Reason: the message has ids only, a deleted object has its name nowhere else, and the core runs the change anyway.
- D23 (2026-12-28, part 5): a step in a notice is its label in quotes ("Column users.email changed" was not applied: ...), since labels are whole sentences and not "Rename column" as in RT-01.5's example. The person whose value stays reads "Yours, varchar(255), took its place.".
- D24 (2026-12-28, part 5): whoever is replaced knows it by their own id, which the editor has from its first confirmed change. Reason: before that nothing of this tab's can have been replaced, so another tab of the same person that changed nothing shows no notice.
- D25 (2026-12-28, part 5): a notice with a text that the person wrote stays until it is closed and has Copy text, every other one 12 seconds. A Restore that met changes is one sentence and not one for each field. Reason: the rule about typed text, and RT-05.5.
- D26 (2026-12-28, part 6): the services tell a port, `AccessChanges`, of a person, a session, a diagram, who can look at a diagram, or everybody, and the connection then does the check of every 30 seconds at once. A deleted team, group or account and a password set by a mailed link tell everybody. Reason: nothing is decided twice, so a place that is forgotten is late and never wrong, and these are too rare to count whom they reach.
- D27 (2026-12-28, part 6): a change that is refused with `forbidden`, or waits when the level drops, stays in the document and is held (`LiveSession.isHeld`); the server says the level after such a refusal, and with edit again what waits is sent. Reason: RT-04.3 keeps it on the screen, and taken out it would only be named in a notice.
- D28 (2026-12-28, part 6): 4404 has the text `deleted` when the diagram was deleted. Reason: RT-04.3 has a sentence of its own for it. Only somebody who had a level until that moment hears it; every other answer stays the same for both.
- D29 (2026-12-28, part 6): `joined` has the person's `user_id`. Reason: after signing in again the editor has to know whether it is the same account, and before a first confirmed change nothing else told it.
- D30 (2026-12-28, part 6): while signed out the person can go on editing, and the changes wait. Who is signed in is asked when they come back to the tab. Sign in leads to `/login` without `next`. Reason: signing in happens in another tab, and the same diagram opened there would take the tab lock (PG-08.6).
- D31 (2026-12-28, part 6): the docs read the diagram again when a change comes, at most once a second, and run no core with the changes. The question every 30 seconds stays beside it. Reason: the `GET` with `If-None-Match` is there and keeps the place, and a lost connection needs no other way.
- D32 (2026-12-28, part 6): the `access` message comes with the same level when a diagram became public or private or got a new link, and the editor asks for the rest. Reason: no new message for something that is rare.
- D33 (2026-12-28, part 7): the recovery draft of a live diagram has the waiting batches themselves (`live.read_waiting`), under the diagram and the account. The next page joins from the revision under the oldest of them, though its document is newer, and learns by the `batch_id`s which the server has; the rest goes over the connection as it was, past the core. Reason: nothing of others is replaced, a batch that was stored is never made twice, and the server needed no change.
- D34 (2026-12-28, part 7): kept changes are offered after a closed tab, and sent without a question after an update of the server and after a crash of the core (in place of D18's whole save). Reason: in those two the person never left.
- D35 (2026-12-28, part 7): what came in while the waiting changes were sent is told together, in a list when something was refused, else as one notice. Reason: RT-04.5, and a list over the canvas for a replaced value alone is too much.
- D36 (2026-12-28, part 7): no list of the waiting changes, only their number in the save status. Reason: no criterion asks for it, and Undo names the last one. `waiting-changes-dialog.svelte` and `away-too-long.ts` of the plan were not made; the question after a day is the one of SV-06.10 with other words.

## Handoff

- Done: part 6. Whoever loses access or their session hears it at once and keeps what they made.
  - Server: the port `AccessChanges` (`features/access/access_changes.rs`, `AppState.access_changes`), which `OpenConnections` takes; one call after the transaction in the services of grants, sharing, diagrams (move, delete), teams, groups, invitations (accept), users, accounts, password reset and sessions. `Conversation::check_access` is the one look. `AccessRepository::is_diagram_there` tells a deleted diagram apart.
  - Editor: `live-access-follower.svelte.ts` (levels, the end of a connection, who signed in), `signed-out-banner.svelte`, `LiveSession.isHeld` and `userId`. The banner of TM-03.5 has a third sentence, "This diagram was deleted.". `ServerStorage.readLevel` also takes who can look at the diagram. Manage access closes by itself when the right to it ends, with its toast once.
  - Docs: `docs-live-follower.ts`, joined with the revision of the entity tag; it reads no change whole.
  - The design preview has `?show=diagram-deleted`, `?show=signed-out` and `?show=other-account`, for the owner's look.
- For the author of `single-sign-on` (#1223): wherever a session ends or a membership changes, call `access_changes.tell(...)` once after the transaction: `AccessChange::OfPerson(user_id)` for a membership and for all sessions of a person, `OfSession(token_hash)` for one session. A new `AuditKind` has to be sorted into `can_change_access` in `tests/live_access.rs`, which does not compile without it. A session that ends by time needs no call.
- CI on part 5 (`da80d214`), read before this part's first push: `performance` passed this time (PF-01.5 is a flake of the runner), and everything else but `server e2e`: 463 passed and 2 failed, both twice, so it is no flake and **not mended yet**.
  - `live-nobody-disturbed.spec.ts` "RT-01.8 the selection, pan and zoom stay" and `live-undo.spec.ts` "RT-01.8 a restore by somebody else": "Selected tables" is not in the Inspector. Part 5's mending (opening the Inspector first) did not help, since nothing is selected.
  - The trace says: after the click `users` has `aria-pressed="true"`. After the first Shift-click no table has it: the app's `SelectionState` is empty, while `orders`, and later `products`, have the class `selected` and the ring of the canvas library alone. No request and no load is near it.
  - The same steps pass on the static build (SE-01.1 in `canvas-behavior.spec.ts`, at 100%, one page). Here it is the server build at 45% with a second page open. It may be a fault of the app and not of the test. The cause was not found by reading: every caller of `SelectionState.clear`, `select` and `forget` was looked at.
  - This part adds "SE-01.1 Shift-click selects several tables of a live diagram" with one page to the first file, which says whether the second page matters.
- CI on this part's commit is open. Not run yet: `tests/live_access.rs` (13 tests), the test of `open_connections.rs`, two changed tests of `live_connection.rs`, `docs-live-follower.test.ts`, the new tests of `live-saving`, `live-session`, `web-socket-connection`, the storage controller and `server-storage`, `live-access.spec.ts` (11 tests), `live-docs.spec.ts`, and the additions to `access-ended-preview.spec.ts`. Run here: `bun run check`'s three steps, `cargo fmt --check` and clippy of the server. The static build measured here: 1,005,336 bytes of JavaScript of 1,010,000, `core.wasm` and `live-core.wasm` as before.
- Changed on purpose: `docs-public.spec.ts` (DC-01.4) and two tests of `manage-access-people.spec.ts` (TM-07.4) run without a live connection now, since with one the page hears of it before their steps; `live-docs.spec.ts` and `live-access.spec.ts` have the live side.
- For part 7, first: the two failed tests above, with the new one's result. Then: `LiveAccessFollower.ended` does nothing yet for `diagram_changed` and `app_updated`, and Save then says `offline`. `LiveSaving.#tellConflicts` shows one notice for each message. Coming back, collect the conflicts of all messages and give them to `showConflictNotice` once, or show them as a list. The restored draft goes the way of before (saved whole, with the conflict question). A draft written while live is dropped once everything is confirmed. Coming back with a lower level holds what waits (tested in `live-session.svelte.test.ts`).
- For part 8: refused code has a first sentence ("Your code was not applied and stays in the editor: ..."); RT-06.4's own words are still to come. Typed code that was not sent when the diagram is loaded again is not counted as waiting (`#loadAgain` asks the core only). Code that waits when the level drops is held as any change; no test types it.
- For part 9: thumbnail and share image go out after each confirmation of one's own changes, as after a save before; the share image has no wait of its own.
- Known and left: on another server process with the same database a change of access is heard after at most 30 seconds, and who can look at the diagram not before the next load. The operator's `reset-password` is another process too. When somebody deletes a table that is open here and was changed at the same moment, both notices come (RT-01.8's and RT-01.5's). A line that is dragged while its table is deleted ends with the core's refusal, or with nothing.
- Server specs without a live connection (`refuseLiveConnections`): `diagrams-saving`, `diagrams-save-status`, `diagrams-conflicts`, `diagrams-leaving`, `diagrams-size-bound`, `diagram-settings`, `access-lowered`, `version-page`, `version-restore`, `version-compare`, `version-compare-sides`, two tests of `version-tagging`, NV-08.3 of `diagrams-switching`, one of `docs-public` and two of `manage-access-people`. Part 7 gives its cases a live test of their own.
- Checked by the adviser on 2026-12-28: part 6 read (the port and each place that tells it, the look, holding what waits, signing in again), nothing to change; its CI still ran, and two tests of part 4 fail, see Handoff.
- Left: parts 7 to 10.
- Decisions: D26 to D32.
- Files: the ones above, `live-session.svelte.ts`, `live-saving.svelte.ts`, `web-socket-connection.ts`, `diagram-storage-controller.svelte.ts`, `diagram-editor.svelte`, `followed-docs.svelte`, `people-messages.ts`, `packages/core-protocol/src/live.ts`, `09-core-interface.md`, `CHANGELOG.md`.
- Open questions: none for the owner.
