# live-editor Every diagram on a server is live (#173)

Server mode only (decision D26). The server orders live changes (`archive/live-server/`) and keeps the code of a diagram (`live-code`), and the core has the editor's half of both; no editor connects yet. This task connects it: changes are saved as they are made and seen by everybody, conflicts have a notice, a lost connection loses nothing. Avatars, cursors and selections are the next task, `presence`. It covers RT-01, RT-04 to RT-07 in `docs/plans/acceptance/05-sharing-teams.md` as far as they are not ticked. It is one task because an editor that is live but does not save, or not in Code mode, must not reach `develop`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-editor part N from docs/plans/archive/live-editor/README.md.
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
| Criteria | RT-01.2 to RT-01.6, RT-01.8, RT-01.9, RT-04.2 to RT-04.6, RT-04.8, RT-05.1, RT-05.5 (but for RT-07.6's version), RT-05.6, RT-06.1, RT-06.2, RT-06.5, and the Playwright halves of RT-06.3 and RT-06.4, RT-07.1, RT-07.2, RT-07.5, RT-07.7, RT-07.8 (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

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
- [x] Part 7 Offline and back (2026-12-28; what has not run again is in Handoff)
- [x] Part 8 Code with several people (2026-12-28; its tests have not run yet, see Handoff)
- [x] Part 9 Without a connection, and pictures (2026-12-28; its tests have not run yet, see Handoff)
- [x] Part 10 Fast enough, and ready (2026-12-28)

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
- D37 (2026-12-28, part 8): the recovery draft has typed code that is in no batch as `unsentCode`: the text it was typed in and its changes of that text, which `live.read_waiting` answers as `unsent_code`. The next page compares that text with the code of now line by line and puts the changes back into the code editor as typed ones, once the changes kept beside them have their answer. Changes in one line go back together or not at all; what somebody else changed meanwhile is shown in a dialog with Copy text. Reason: RT-06.2, and nothing of others is replaced. The draft's whole document is opened only without a connection and when the kept changes are too old.
- D38 (2026-12-28, part 8): as D34, code is offered after a closed tab, and goes back without a question after an update of the server and after a crash of the core.
- D39 (2026-12-28, part 8): refused code without an error of its own (both replaced the same place) has another save status, "Your code is not saved. Change it to send it again.". Save and tagging a version say the same as the status and do not claim that all is saved. Reason: there is no error to fix, and it is sent again only when its person types (D18 of `live-code`).
- D40 (2026-12-28, part 8): `details.object` of a `code_conflict` has the `table` of a column, and the notice is "Your code no longer fits: Omar added the column users.email.". Without an object it says who changed the same code. Reason: many tables have a column of one name.
- D41 (2026-12-28, part 8): when the diagram has to be loaded again, the editor first gives the core what is still being typed, so it counts as waiting. Reason: the core alone was asked before, and the last 300 ms of typing were lost.
- D42 (2026-12-28, part 9): the batches of a diagram are held to 24 MiB beside the 24 hours: one that is in the stored document goes once those after it take that much. All before it are of no use then, so whoever needs one gets `reload_needed`. It is measured when the document is written, after 4 MiB of new batches or when nobody receives. Reason: 20 autosaves of 2,000 tables are 118 MB, and usual changes of about 340 bytes never get there; the newest five whole documents are enough for a short loss of the network.
- D43 (2026-12-28, part 9): until somebody else's change comes in, a person counts as alone, and the pictures go out after each confirmed change as before. From then on the last to change something sends them after 10 seconds without a change of anybody's, or after 60 seconds while one person alone goes on. Reason: no message says who else is there before `presence`, and alone it has to be as today (DM-01.6, SH-04.2).
- D44 (2026-12-28, part 9): whoever leaves the editor within the 10 seconds sends the pictures at once. When the tab is closed, or the person may not edit any more, nobody sends them and the next change does; with the network lost they wait, and go out after it is back unless somebody else changed something. Reason: nobody hears that a tab closed, and the pictures are as old as after an upload that failed, which DM-01.6 allows.
- D45 (2026-12-28, part 9): the notice that there is no live editing comes once for a diagram, also when the question after a conflict loads it again and that tries again, and only to somebody who may change it. Reason: RT-07.7 says once, and for somebody who only looks "Others see your changes" is not true.
- D46 (2026-12-28, part 10): the budget of all JavaScript goes from 1,010,000 to 1,020,000 bytes, by the rule of the budgets file (the next 10 kB): the static app was 1,010,027 at the start of this part, 27 over. Reason: nothing was left to take out, and a smaller step would be over again with the next text.
- D47 (2026-12-28, part 10): the server's times are a test, `tests/live_batch_speed.rs`, in place of the example of that name, and it runs in the optimized step beside `live_code_speed`, on both databases. It wraps the port `BatchRepository`, so the time that storing a batch takes is told apart, and the 20 ms are for all the rest, the slowest of 100 batches of each kind. The memory of RT-01.9 has a test of its own, `live_document_memory.rs`. Reason: an example fails nothing, and the disk's time is not the batch's.
- D48 (2026-12-28, part 10): `live-speed.spec.ts` is in the performance job with the others, which builds an optimized server with the app's server build in it first. Reason: no new required check, and an unoptimized server would be most of what is measured.
- D49 (2026-12-28, part 10): the `live` budget is 200 ms: 118 ms, the slowest of the first CI run, times the spread between CI's runners, plus about 10%, up to the next 50 ms, as for `dbmlSync`. Reason: one run says little of the slowest runner, and it stays far below the 500 ms of RT-01.2.
- D50 (2026-12-28, part 10): with `single-sign-on` merged the budget of all JavaScript is 1,030,000 bytes, set once for both: 1,029,247 measured here. It takes the place of the 1,020,000 that each of the two had (D46).
- D51 (2026-12-28, part 10): every session from the provider that is stored tells `AccessChange::OfPerson`, whether or not the sign-in changed a membership, at the one place where they are stored (`store_provider_session`). It covers an account made with an invitation too. Reason: the port says that one call too many costs only a question, and `create_provider_session` needs no new answer in both databases.

## Handoff

- Done: part 10, the last one. Live editing has its budgets, and the pull request is ready for the adviser once CI says so (below).
  - Browser: `apps/web/tests/performance/live-speed.spec.ts` with the budget `live`, in the performance job, which builds an optimized server first.
  - Server: `tests/live_batch_speed.rs` (in place of the example), judged in the optimized step on both databases, and `live_document_memory.rs` in the core.
  - The two Rust tests of tagging in `live_saving.rs` name RT-07.5 now.
- CI: every one of the 62 checks passed on `8500a789`, with develop and `single-sign-on` in it: 542 server specs, 25 speed tests, the Rust tests on both databases and on Windows, and the acceptance check. The commit after it changes only this file; the pull request is marked ready once its checks have passed too.
- What had failed on `5288872c`, mended in `8a311770`:
  - RT-06.1 was a fault of the app. CodeMirror stops measuring, and forgets to scroll by what came above, when nothing in sight has another height and nobody asked for a measurement. The trace had the scroll place at 1818 before and after. `applyCoreEdit` asks for one now; `elementAtHeight(0)` stays, since it makes that happen before the marks of the errors come.
  - RT-07.8, the diagram of the last release: the test was wrong. The file ends with a line break, which no answer has; opening changes nothing.
  - RT-07.8, the private diagram: the test was wrong. The thumbnail's own 60 seconds since the last one (DM-01.6) come on top of the 10.
  - SH-05.6: the window can be gone before the click has its answer; the test takes that.
- Measured on CI:
  - RT-01.2, 500 tables, eight rounds: two runs: a table added 48 to 97 ms, a column renamed 39 to 129, a table moved 46 to 76, about 48 in the middle; the slowest is the first rename of each run. The budget is 200 ms (D49).
  - RT-01.9, 2,000 tables, ten changes a second: no task over 50 ms, standing still or panning, and no frame dropped.
  - RT-01.9 on the server, 2,000 tables (5.9 MB), the slowest of 100 beside storing it, SQLite and PostgreSQL: moving a table 4.5 and 6.6 ms, renaming a column 0.4 and 0.7, adding a table 4.1 and 4.8, of 20. Storing one took 2.8 ms at most, so the 22 to 447 ms of `live-server` did not come again.
  - Not judged: opening that diagram 151 and 190 ms, saving it whole 252 and 284 ms at most.
  - Typing code while somebody else makes ten changes a second on 2,000 tables: no task over 50 ms (the question of part 8, for the log only).
- JavaScript: 1,029,255 bytes with `single-sign-on` on CI, of 1,030,000 (D50), so 745 are left.
- For the author of `presence` (RT-02): `presence` messages are read by the server and told to nobody yet, and `people` in `joined` is empty. Whether others are there is known only from their changes (`PictureTurn`, D43), which `presence` can replace. `live-speed.spec.ts` has `sendChanges`, a second person without the app, to measure cursors with.
- Not measured: the bytes of a real diagram of 2,000 tables in the database. `live_log_size.rs` saves a document of 3 MB 20 times beside somebody who is live and checks the sums in the rows: more than 60 MB before the bound, and between 24 MiB and 24 MiB with one document more after it. For 5.9 MB that comes to 118 MB and about 30 MB, by calculation.
- A "saved view" is in no table of 0.1.0-beta.2, so `live_old_diagrams.rs` has a diagram with two versions and a share link only. The document is the library of that release, which is the same file as today's.
- Known and left: the first change of somebody who has not met anybody else sends the pictures at once, and so does what still waited for the end of its 60 seconds when somebody else's first change comes. So there can be one more upload when a second person begins, and none after that.
- "Every spec of Code mode passes on a live diagram" is checked by `tests/server/code-mode-whole.spec.ts` alone, on the server; `tests/e2e/code-mode-*` run on the static build.
- Known and left, from part 8: code of an earlier page that was sent and refused on the next one is named in the notice with its text and does not go back into the editor. A dialog with code that has no place is the last place that has it once the draft is written again.
- RT-04.4 is covered whole now. `single-sign-on` (#1223) is merged in: a session from the provider that ends by its time while a connection is open closes with 4401 (`rt_04_4_a_session_from_the_provider_ends_by_its_time_with_4401`), and a sign-in at the provider, Disconnect and an account made with an invitation tell `AccessChange::OfPerson` (D51), each with a test in the `single_sign_on_*` files. Disconnect can change access, connecting and the values of a claim cannot (`can_change_access`). Migration 0020 is develop's; this branch has none.
- For whoever adds a way in which a session ends or a membership changes: call `access_changes.tell(...)` once after the transaction, and sort a new `AuditKind` into `can_change_access` in `tests/live_access.rs`, which does not compile without it.
- Known and left: on another server process with the same database a change of access is heard after at most 30 seconds, and who can look at the diagram not before the next load. The operator's `reset-password` is another process too. When somebody deletes a table that is open here and was changed at the same moment, both notices come (RT-01.8's and RT-01.5's). A line that is dragged while its table is deleted ends with the core's refusal, or with nothing.
- For the author of `discussions-panel` (B7), which starts after this task: `diagram-editor.svelte` has the banners above the canvas in this order: recovery offer, newer file, tab lock, access ended, signed out, updated. A new one goes behind them and is loaded as they are (`load-live-saving.ts`). Live state is read from `liveSaving` and `controller.isLive`, never from the socket. The messages `discussion` and `discussion_read` arrive at `LiveSession.#receive` and are dropped there today, so they need a listener beside `onAccess`. Who may comment but not edit is live too, with a read-only editor. Reload in a question and coming back after a day open the document again, and the panel has to follow `session.openCount`.
- Server specs without a live connection (`refuseLiveConnections`): `diagrams-saving`, `diagrams-save-status`, `diagrams-conflicts`, `diagrams-leaving`, `diagrams-size-bound`, `diagram-settings`, `access-lowered`, `version-page`, `version-restore`, `version-compare`, `version-compare-sides`, two tests of `version-tagging`, NV-08.3 of `diagrams-switching`, one of `docs-public`, two of `manage-access-people` and SH-02.4 of `sharing-manage-access`.
- Tools for tests: `followLiveConnection` has `loseNetwork`, `comeOnline` and `changeNextJoin`; the `server` fixture has `kill` and `startAgain`; `keptChangeCount` and `keptCode` read the drafts; `live-code-steps.ts` opens the shop with its code for two people. `startProxyWithoutSockets` is a proxy that refuses WebSockets until `letSocketsThrough`.
- Left: nothing of this plan.
- Decisions: D46 to D51.
- Files: the ones above, `code-editor-extensions.ts`, `live_old_diagrams.rs`, `live-pictures.spec.ts`, `private-embed.spec.ts`, `performance-budgets.json`, `ci.yml`, `changes.ts`, `server-tests-on-both-databases.ts`, `09-core-interface.md`, `CHANGELOG.md`.
- Open questions: none for the owner.
