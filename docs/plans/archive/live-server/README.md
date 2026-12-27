# live-server The server's order of changes (#1053)

The first of three tasks that let several people edit one diagram (decision D26), server mode only. The server puts the batches of all editors in one order, stores each before anybody is told and passes it on over a WebSocket. No editor connects yet: `live-code` adds the DBML text and `live-editor` the editor. It covers RT-01.1, RT-01.7, RT-04.1, RT-04.7, RT-04.9, RT-04.10, RT-07.3 and RT-07.4 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-server part N from docs/plans/archive/live-server/README.md.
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
| Worktree | `worktrees/live-server` | 2026-12-27 |
| Branch | `feat/live-server` from `origin/develop` at `ba4e2ff8`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1053] summary` | 2026-12-27 |
| Pull request | #1154 (draft; part 7 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1053 (RT-04), with #173 (RT-01) and #1056 (RT-07); part sub-issues #1147 to #1153 (label `part`) | 2026-12-27 |
| Criteria | RT-01.1, RT-01.7, RT-04.1, RT-04.7, RT-04.9, RT-04.10, RT-07.3, RT-07.4. RT-01.9 is only measured here; `live-editor` closes it (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/live-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1053] merge develop into feat/live-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/live-server/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing a person can see changes: no page, text, setting or changelog line. `apps/web/` stays as it is, but for generated protocol types when a type needs them.
- `core.wasm` does not grow: the editor's half in the core is behind a cargo feature `live`, off in the WASM builds until `live-editor` turns it on, and on in the server and in the core's tests.
- The core stays free of I/O, clocks, randomness and people's names: times, ids and user ids come in as values (D3 of `docs/plans/archive/own-undo/README.md`).
- No answer, close reason or log line tells whether a diagram exists to somebody without a level on it. No log line holds an operation, a document or a share id.
- SQL exists for SQLite and PostgreSQL; CI runs the repository tests on both, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.
- Reading, running and writing a document is work of many milliseconds on a large diagram: it runs off the threads that answer requests, and no lock on one diagram holds up another.
- Tests of time use the fake clock of `tests/common/`; no test sleeps for seconds to wait for one.
- Another task may run beside this one. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours. Touch `state.rs`, `routes.rs`, `config.rs` and `tests/guards.rs` as little as possible.
- The names on the wire are those of `09-core-interface.md`. A name may change when building shows a better one, a rule not without a new decision; change the document in the same commit.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-live-document.md` | opus | #1147 | One batch on an open document in the core, and its time and memory on 2,000 tables (RT-01.9 measured) |
| 2 | `part-02-the-editors-half.md` | opus | #1148 | Waiting batches taken back and run again, and three simulated editors that end equal (RT-01.1) |
| 3 | `part-03-stored-batches.md` | opus | #1149 | Batches in both databases, and every reader with every batch in it (the storage half of RT-07.3) |
| 4 | `part-04-one-order.md` | opus | #1150 | The open diagrams of the server: accept, answer again, two servers (RT-04.7, RT-04.9) |
| 5 | `part-05-the-connection.md` | opus | #1151 | `GET /api/diagrams/{diagram_id}/live`: the handshake, joining, passing on (RT-04.1) |
| 6 | `part-06-limits-and-stopping.md` | opus | #1152 | Slow receivers, too large batches, and a server that stops (RT-04.10, the server half of RT-04.8) |
| 7 | `part-07-one-way-to-save.md` | opus | #1153 | `PUT` in the same order, imports and whole-document changes, and the pull request ready (RT-07.3, RT-07.4, RT-01.7) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 The live document (2026-12-27; CI on its last commit is still open)
- [x] Part 2 The editor's half (2026-12-27; every Rust test and CodeQL passed on `45688760`, CI on the handover commit is open)
- [x] Part 3 Stored batches (2026-12-27; its tests have not run yet, CI on its commit is open)
- [x] Part 4 One order for each diagram (2026-12-27; CI on its last commit is open)
- [x] Part 5 The connection (2026-12-27; its tests have not run yet, CI on its commit is open)
- [x] Part 6 Limits and stopping (2026-12-27; its tests have not run yet, CI on its commit is open)
- [x] Part 7 One way to save (2026-12-27; its tests passed on every system and both databases on `f1064cf0`; #1154 is marked ready only after every check of the last commit)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/live-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the editor's half in the core (taking waiting batches back and running them again) is built here and not in `live-editor`. Reason: RT-01.1 simulates three editors, and a second implementation in the test would prove nothing.
- D3 (2026-12-27, adviser): until `live-code`, a batch for a diagram whose `dbml_text` is not null is refused with `unsupported`, and so is a batch with `code_changes`. Reason: the server cannot change the text yet, and a text that disagrees with the schema must never be stored.
- D4 (2026-12-27, adviser): the connection checks session and level every 30 seconds already here and closes with 4401 or 4404. Reason: the socket is reachable as soon as this is merged, and nobody may go on receiving after their access ended. Doing it at once (RT-04.3, RT-04.4) is `live-editor`.
- D5 (2026-12-27, adviser): `presence` messages are read, checked for their size and dropped. Reason: `presence` is a task of its own, and RT-04.10 limits them.
- D6 (2026-12-27, adviser): `PUT` stays the way today's editor saves, and joins the same order: with nobody connected it does what it did, at the same cost. Reason: every self-hosted server runs on it until `live-editor`.
- D7 (2026-12-27, part 1): `replaced` names only the last person who set a value, and leaves out what the core changed by itself (a check that follows a renamed column, an index that lost a deleted one). A group or schema that an object lost by a delete is in it. Reason: the ones before were told when their value was replaced, and nobody set a derived value.
- D8 (2026-12-27, part 1): D3 is kept inside `LiveDocument::run`, and a `document.replace` alone in its batch is the exception. Reason: no caller can store a text beside another schema, and `PUT` of a document with text needs it (part 7).
- D9 (2026-12-27, part 1): `peak_alloc` 0.3.0 (MIT) is a dev dependency of the core. Reason: the memory has to be counted, and the workspace forbids the `unsafe` that an allocator of our own needs. No product carries it.
- D10 (2026-12-27, part 2): the core's feature `live` turns on `serde_json/float_roundtrip`. Reason: without it a number read from its own text can come back with another last digit, and a place on the canvas passes through several texts on its way to a copy.
- D11 (2026-12-27, part 2): an own batch that no longer runs here is told of at once in the answer of `live.receive` (`not_applied`), before the server's `refused` comes. Reason: the canvas changes at that moment, and the later message has nothing to add.
- D12 (2026-12-27, part 2): `live.start`, `live.receive` and `live.stop` are answered beside the registry and `REQUEST_TYPES`, so `hello` does not name them. Reason: the list is compared with the TypeScript protocol, which stays as it is until `live-editor`.
- D13 (2026-12-27, part 2): on a live document an import runs from the operations that are sent, not from the typed paste, and its DBML text is not kept; `dbml.edit`, and `dbml.get` of a kept text, are `unsupported`. Reason: every copy has to do the same, and D3.
- D14 (2026-12-27, part 2): undoing a Restore sends the document before it as `document.replace`, only while nobody else changed anything since. Reason: `changes.revert` cannot carry a whole document. A change that the server takes just before that undo is replaced, as by any Restore, and `replaced` names it.
- D15 (2026-12-27, part 3): each database adapter reads a document in one place (`read_diagram`), below the ports, so `find` and `find_shared` answer with every batch in the document. Reason: no caller can forget it, and nothing above the ports changed.
- D16 (2026-12-27, part 3): when a batch after the stored document is missing or does not run, reading the diagram fails with `internal`. Reason: a document without a confirmed change would be shown and saved as if it were the newest.
- D17 (2026-12-27, part 4): the document moves out of `diagrams` into `diagram_documents` (`diagram_id`, `revision`, `document`), in migration 0014; `diagrams.document_revision` is gone. Reason: with 5.9 MB SQLite wrote 5.8 MB of log and took 12 ms for each batch whose `updated_at` had another length, against 4 KB and 0.04 ms (measured with SQLite 3.54.1 on the laptop).
- D18 (2026-12-27, part 4): while a batch runs and is stored, the document is taken out of the open diagram and put back only once the database has the batch. After a conflict, a failure or a panic the next one reads it from the database. Reason: nobody can work on a change that is not stored, whatever goes wrong; opening again is rare.
- D19 (2026-12-27, part 4): one task looks after all open diagrams once a second (`upkeep.rs`), and what is due is decided on the clock. A diagram that the last person left is written and closed by the next round. Reason: tests call the round on the fake clock, and a dropped connection has nothing to do.
- D20 (2026-12-27, part 4): the level is asked first, then the known `batch_id`, then edit. A stored batch keeps `connection_id` and `replaced`. Reason: without a level nobody learns anything, and what was confirmed is answered as the first time, also after the level went down.
- D21 (2026-12-27, part 4): after five tries a batch is `refused` with `conflict`; one whose `base_revision` cannot be compared is answered with `reload_needed`; when storing fails there is no answer but an error. Reason: a refused batch is gone in the editor, and one that failed may be stored.
- D22 (2026-12-27, part 5): connections have no timers. Each round of the upkeep (`rounds` in `OpenDiagrams`) wakes them, and they decide on the clock what is due. Reason: D19; tests move the fake clock and call one round.
- D23 (2026-12-27, part 5): what goes out is written beside the reading, from a queue; a close code goes before all that waits in it. Reason: an editor that receives slowly is still heard, and one whose access ended gets nothing more.
- D24 (2026-12-27, part 5): a batch of an editor that has not joined, or not since `reload_needed`, is answered with `reload_needed` and not stored. Reason: its sender would never hear that it was confirmed.
- D25 (2026-12-27, part 5): the answer to an own batch goes out after the events before it, and a batch sent again that another server took makes this one tell the changes up to it first (`tell_up_to`). Reason: an editor cannot run a batch behind a missing one.
- D26 (2026-12-27, part 5): an open connection does not renew the session (`SessionService::is_working`). Reason: no answer could send the cookie again, so the browser would lose it while the stored session goes on.
- D27 (2026-12-27, part 5): two more close codes, 1008 for a message that cannot be read and 1011 when the server failed. When the check of session and level fails, the connection stays until the next one. Reason: the document named none for these; a database that does not answer passes on no change either.
- D28 (2026-12-27, part 6): the size of an open document is added up from what each batch changed (`Change` has every value before and after), never less than the truth and at most a comma for each new object more. The whole document is written to count it only before the first batch after opening, after changes of another server, and when a batch seems too much. It is checked after each operation. Reason: a batch costs what it changes, and a few bytes (`table.duplicate` many times) could fill the memory before a check at the end.
- D29 (2026-12-27, part 6): a batch that makes the document no longer than it is runs even when that is over the limit. Reason: otherwise nobody could make such a diagram smaller.
- D30 (2026-12-27, part 6): one person may have 50 connections to one diagram and 200 in all on a server; a further handshake gets 429 `too_many_connections`, after the level. Reason: far more than anybody's tabs and devices, and it bounds what one account can make the server hold.
- D31 (2026-12-27, part 6): the batches missed before `join` do not count as waiting, and one message alone may be over 16 MiB; joining again while missed batches still wait closes with 4408. Reason: an editor that was away for long would otherwise be closed each time it comes back.
- D32 (2026-12-27, part 6): the socket reads 1 MiB more than the largest batch, so that one a little too large is refused by its id. Beyond that it closes with 1009, which a browser that is still sending may not see. Reason: the library stops reading at the start of such a message.
- D33 (2026-12-27, part 6): when the server stops, 1001 goes out after all that waits, unlike every other code (D23). The connections have the grace period of the requests in flight, beside those. Reason: the batch a connection is at gets its answer.
- D34 (2026-12-27, part 6): old batches of all diagrams are deleted at the start and once a day, 1,000 at a time, by the upkeep's task. Reason: writing a document deletes only those of its own diagram.
- D35 (2026-12-27, part 7): a connection that the server closes has 30 seconds instead of 5 to take the close code. Reason: for a slow editor the code waits behind the megabytes that the network holds already; on CI's Ubuntu runner 4408 never arrived.
- D36 (2026-12-27, part 7): `PUT` becomes a batch while somebody on this server receives; otherwise it is stored as before, byte for byte, and an open diagram that nobody receives is forgotten. People on another server get `reload_needed` with their next look. Reason: D6, and asking the other servers would cost every save.
- D37 (2026-12-27, part 7): a document saved as a batch is not held to `DBTABLESKETCH_MAX_DIAGRAM_BYTES` again. Reason: the route limited it, and the same `PUT` must not depend on who is connected.
- D38 (2026-12-27, part 7): without a `revision` a version is tagged from the document as it is read, and a batch that comes right after is no conflict. Reason: with several people editing a large diagram, trying again could fail each time (RT-07.5).
- D39 (2026-12-27, part 7): the size of a document is counted when the diagram is opened. Reason: the first batch after opening took 24 to 29 ms on 2,000 tables, more than RT-01.9 allows, since it wrote the whole document to count it.
- D40 (2026-12-27, part 7): a server that stops writes the open diagrams and the last audit events beside each other. Reason: one after the other, behind 8 seconds of grace, could pass the 10 seconds of SV-01.9.

## Handoff

- Done: all seven parts. Part 7: a saved document in the order of the live changes, tagging without a `revision`, and RT-01.7's tests.
- Part 7, for `live-editor` and `live-code`:
  - `DiagramService::save` asks `LiveService::has_receivers`. With somebody connected `save_document` makes one batch with a `document.replace` (no `connection_id`); otherwise the save is as before and `take_in_saved` tells the open diagram (D36, D37).
  - Such a batch holds the whole document and stays in `diagram_batches` for 24 hours, 5.9 MB for each save on 2,000 tables. When `live-editor` comes, only an editor without a connection saves this way (RT-07.7), but many autosaves beside others would fill the database: think of it there.
  - `POST .../versions` may leave out `revision` (D38). `VersionRepository::tag` answers `Tagged { revision }`.
  - `AppendOutcome::Stored` and the statement behind it give the diagram's `access`.
  - Tests: `tests/live_saving.rs` (9); `LiveServer::send` meets the open diagrams of the running server, `LiveServer.server` is another server on the same database. `live/whole_changes_tests.rs` (4): an import whose foreign key goes to a table that was deleted at the same moment, and a reset that would move one, are refused with `not_found` and who did it; everything else of RT-01.7 is applied.
- Fixed on the way: a slow editor never got 4408 on a slow runner (D35), and the first batch after opening counted the size (D39).
- Measured in CI, 2,000 tables (5.9 MB), median of each run, SQLite and PostgreSQL 15:

  | Step | SQLite | PostgreSQL 15 |
  |---|---|---|
  | Moving a table | 2.5 to 4.9 ms | 3.5 to 4.6 ms |
  | Renaming a column | 0.7 to 0.8 ms | 1.5 ms |
  | Adding a table | 2.6 to 5.2 ms | 3.3 to 4.9 ms |
  | `PUT`, nobody connected | 153 to 167 ms | 186 to 198 ms |
  | The same on `develop` | 173 ms | 208 ms |
  | `PUT` while somebody is connected | 299 to 349 ms | 277 to 313 ms |

  After D39, 17 of 1,200 batches took more than 20 ms, from 22 to 447 ms, at other places in each run. That looks like the runner's disk, but the time of the commit was not measured apart. RT-01.9 is `live-editor`'s to close and has to say how it counts those.
- Known flake: `a_chain_of_750_tables_is_laid_out_quickly` took 5.05 s against its 5 s on a loaded Ubuntu runner on `f1064cf0`; it takes 2.3 to 2.9 s otherwise, on `develop` and here.
- For the adviser: every check passed on `91bd1467`, then `audit-log` (#1162) came to `develop` and is merged in. Opening a live connection writes no audit event (`WRITES_NO_EVENT`); its request is in `tests/common/diagram_requests.rs`, and `audit_secrets` takes its 426 as an answer too (the one test of 1,548 that the merge broke). RT-01.7, RT-07.3 and RT-07.4 have their tests; RT-07.5 has only its server half.
- Decisions: D1 to D40.
- Left: nothing in this plan.
- Open questions: none.
- Part 6, for part 7:
  - `LiveDocument::run_within(batch, make_id, most_bytes)` is `run` with the limit and fails with `BatchFailure::{Core, DocumentTooLarge}`. `run` measures nothing and forgets the size, so stored batches of others run through it. `growth_of` (`editing/growth.rs`) tells what changes added.
  - `LiveStorage` has `max_diagram_bytes`. A batch is judged in this order: known `batch_id`, level, its own length, then the document's.
  - `LiveEvent::Batch` holds a `ToldBatch { batch, .. }` whose `text()` is the one message all receivers share.
  - `OpenConnections` (in `OpenDiagrams`) counts the connections and tells them to stop. `LiveService::stop_connections` and `connections_ended(longest)` are called by `main.rs`. A `PUT` in flight goes on beside them, and the documents are written after both.
  - A whole document told as a batch (part 7) is one message to each receiver and may be over 16 MiB alone, but closes a receiver with 4408 when others wait beside it.
- For `live-editor`: 1009 and a refusal with `diagram_too_large` must not lead to sending the same batch again. A Restore sends the document as a text inside JSON, which is longer than the document, so near the limit it can be refused where a `PUT` is taken.
- Size of the image (`docker image` job, linux/amd64): 18,761,404 bytes gzip before part 5 and 18,903,961 on `c549c9f6` (47,440,657 unpacked, budget 19,490,000). Part 6 adds no crate: `tungstenite` was there for axum and is named now, to tell a too large message from a lost connection.
- Part 5's test client is `tests/common/live_client.rs`: `LiveServer` (`start_with` changes its state, `tend_at(seconds)` for one round) and `LiveClient` (`open` for any address, `send`, `receive`, `receive_batches`, `receive_close_code`, `assert_was_told_nothing`). Join before moving the clock: a connection starts counting when it is open. A request to `/live` needs `Host` and `Origin`: `own_page_request` in `tests/common/sharing_server.rs`.
- Part 4, for parts 5 to 7 (`LiveService`, from `AppState` with `FromRef`):
  - `join(user_id, diagram_id, revision)` needs view and gives a `LiveSeat { access, revision, missing_batches, events }` or `ReloadNeeded`. First the missing batches, then `events`: none is left out and none comes twice. Dropping the seat leaves the diagram. After the event `ReloadNeeded` the channel is closed until the editor joins again.
  - `accept(user_id, diagram_id, SentBatch)` gives `Confirmed` (everybody was told through `events`, the sender too, so send nothing more), `AlreadyConfirmed` and `Refused` (for the sender alone; `RefusedBatch` serializes to the fields of `refused` without `type`), or `ReloadNeeded`. `AppError::NotFound` means no level (4404). Any other error leaves open whether the batch is stored: close the connection and send no `refused`, so that the editor comes back and sends it again. It goes on when the caller stops waiting.
  - A batch of an answer is an `Arc<StoredBatch>`; its `content` has `connection_id` and `replaced`. `operations` is a `RawValue`, so its numbers pass on as written.
- Part 4 changed the storage of part 3 (D17): `diagram_documents` has the document and its revision, `StoredDiagram` has `document_revision`, and `BatchRepository` has `find_batch`.
- Part 3, for part 4:
  - The port is `BatchRepository` (`features/live/repository.rs`), `batches` in `AppState`. `append_batch(level_check, NewBatch)` judges the level and answers `Stored`, `RevisionConflict { stored_revision }` or `AlreadyStored(batch)`; `NewBatch.revision` is the one after the batch. A known `batch_id` comes before the revision, so a server that ran a batch again behind others gets the first answer.
  - `write_document(diagram_id, document_revision, document, now)` is `false` when the stored one is as new. `batches_after(diagram_id, revision)` is `Gone` for a gap, an unknown revision and a missing diagram.
  - `run_stored_batches` (`features/live/stored_document.rs`) gives the `LiveDocument` of a stored document and its batches; it blocks, so `spawn_blocking`. `find` of the diagrams gives the text with every batch, which can be opened as well. `list_fields_of(&Diagram)` (`features/diagrams/service.rs`) gives the list's fields.
- Measured in CI on `945f6beb` (`live_batch_speed`, release build), a batch through `LiveService::accept` on 2,000 tables (5.9 MB), median and slowest of 100, against RT-01.9's 20 ms:

  | Step | SQLite | PostgreSQL 15 |
  |---|---|---|
  | Moving a table | 3.0 and 6.4 ms | 4.4 and 10.9 ms |
  | Renaming a column | 0.9 and 3.4 ms | 2.1 and 5.2 ms |
  | Adding a table | 3.0 and 5.2 ms | 4.2 and 6.1 ms |
  | Opening the diagram | 232 ms | 219 ms |
  | Writing the document | 48 ms | 71 ms |

  Opening happens once, and again after each conflict with another server (D18): that is what a rolling update costs on a diagram of this size. The bytes of the log were measured on the laptop only (D17). The workflow is out again.
- Tests of parts 3 and 4: on `945f6beb` all 592 server tests passed on PostgreSQL 15, with `tests/live_order.rs` (11) and `tests/diagram_batches.rs` (15).
- The server's half, for parts 3 to 7:
  - `LiveDocument::new(diagram, revision)`, `run(LiveBatch { operations, created_ids, updated_at }, make_id)` gives `RunBatch { revision, created_ids, updated_at, written }`; `to_json`, `diagram`, `revision`. `operations` is the JSON list. A failure leaves the document as it was. An id in `created_ids` that the document has already is `conflict`.
  - `find_replaced(written, sender_id, base_revision, earlier)` and `find_reason(failure, sender_id, base_revision, earlier)` take the `EarlierBatch`es in the order they ran. A second primary key that meets a primary index somebody just added has no `user_id`: the failure names only the table.
  - `Server` in `live/simulated_network.rs` (tests) is the smallest server that keeps the rules: known `batch_id`s answered again, `replaced`, reasons, the batches after a revision.
- The editor's half: `live.start`, `live.receive`, `live.stop`, `live.send`, `live.waiting` (`live_requests.rs`, `live_session.rs`, `editing/history/live_steps.rs`). What building settled is in `09-core-interface.md`, Live editing: `not_applied`, coming back, an empty `changed`, failures that need a reload.
- For parts 4 and 5: an editor needs the batches without a gap. A batch it has already is ignored, one after a missing one fails. After a reconnect the missing batches go first, then new ones. The numbers in a batch have to pass on as they were written.
- Tests: RT-01.1 is four tests of 250 runs (`simulation_tests.rs`, 34 to 38 s each on CI, beside each other); `LIVE_RUN_SEED=<seed>` runs one seed alone. RT-01.3 to RT-01.6 between two sessions are in `live_session_tests.rs`, not to be ticked before `live-editor` has their screens.
- Found by the simulation and fixed: the undo of an added object kept the place where it was added, not where it stood, so taking that undo back, or a batch that failed after it, put the object elsewhere in its list (`editing/revert.rs`). It was there before this task.
- Measured in CI on `bc6f5510` (`live_speed`), `live.receive` with 100 waiting batches, median and slowest of 100:

  | Message | 500 tables | 2,000 tables |
  |---|---|---|
  | A batch of somebody else | 27.4 and 29.7 ms | 128.7 and 134.8 ms |
  | A confirmation | 0.008 and 0.030 ms | 0.009 and 0.033 ms |

  Without the issues, which are found later. The step is out of `ci.yml` again.
- Measured for the server (RT-01.9), 2,000 tables: at most 3.2 ms a batch in part 1 (limit 20 ms), 1.8 ms on `bc6f5510`; an open document 1.70 times its JSON in memory (limit 10).
- `core.wasm`: 470,679 bytes gzip against 470,658 before the task (budget 472,000). The live code is not in it (470,640 without the fix); the 21 bytes come with the fix of `revert.rs`, which static mode needs too.
- CI: on `19532ac5`, where part 3 began, nothing had failed when its push cancelled the run. `develop` at `b4119d27` is merged in. On `45688760` all 1,367 Rust tests passed on Ubuntu, CodeQL too, and nothing had failed; only `acceptance` was still queued. On `f6b26f9b` nothing had failed when the first push cancelled its Windows and end-to-end jobs.
- For `live-editor`: turn on `live` in the WebAssembly build, add the three requests to `REQUEST_TYPES` and the TypeScript protocol (D12). `Core::apply_batch_of` is then used by tests only.
- Files: `crates/dbtablesketch-server/src/features/live/`, `src/main.rs`, `tests/live_connection.rs`, `tests/live_limits.rs`, `tests/binary.rs`, `tests/common/live_client.rs`, `tests/live_order.rs`, `examples/live_batch_speed.rs`, `src/infrastructure/db/batch_sql.rs`, `document_sql.rs`, `batches.rs` and `documents.rs` of both adapters, `migrations/*/0014_diagram_batches.sql`, `tests/diagram_batches.rs`; `crates/dbtablesketch-core/src/live/`, `src/editing/history/live_steps.rs`, `src/editing/revert.rs`, `src/editing/growth.rs`, `examples/live_speed.rs`, `examples/large_diagram/mod.rs`, `docs/plans/09-core-interface.md` (Live editing).
