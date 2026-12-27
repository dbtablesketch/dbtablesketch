# live-code The server's DBML text (#1055)

The second of three tasks that let several people edit one diagram (decision D26), server mode only. The server keeps the DBML text of a live diagram: a change on the canvas becomes edits of the text, typed code becomes a change of the schema, each in one batch. No editor connects yet: `live-editor` comes after it. It covers RT-06.3, RT-06.4 and RT-06.6 to RT-06.8 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is six parts, 4b among them. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-code part N from docs/plans/archive/live-code/README.md.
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
| Worktree | `worktrees/live-code` | 2026-12-27 |
| Branch | `feat/live-code` from `origin/develop` at `b75d6014`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1055] summary` | 2026-12-27 |
| Pull request | #1174 (draft; part 5 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1055 (RT-06); part sub-issues #1169 to #1173 and #1176 (label `part`) | 2026-12-27 |
| Criteria | RT-06.3, RT-06.4, RT-06.6, RT-06.7, RT-06.8. RT-06.3 and RT-06.4 also name what a person sees, which `live-editor` adds: here their Rust tests (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/live-code`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1055] merge develop into feat/live-code"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/live-code/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing a person can see changes: no page, text, setting or changelog line. `apps/web/` stays as it is, but for generated protocol types when a type needs them.
- `core.wasm` and `dbml.wasm` do not grow: what only live editing needs is behind the cargo feature `live`, what needs the reader behind `dbml-import`.
- The core stays free of I/O, clocks, randomness and people's names: times, ids and user ids come in as values.
- No answer, close reason or log line holds an operation, a document, code or a share id.
- Reading a text is work of up to hundreds of milliseconds: it runs off the threads that answer requests, and holds up no other diagram.
- SQL exists for SQLite and PostgreSQL, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Tests of time use the fake clock of `tests/common/`.
- Another task may run beside this one. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- The names on the wire are those of `09-core-interface.md`. A name may change when building shows a better one, a rule not without a new decision; change the document in the same commit.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-text-follows.md` | opus | #1169 | Operations on a live document with a text become edits of it, and the time of reading 2,000 tables is known (RT-06.8 measured) |
| 2 | `part-02-typed-code.md` | opus | #1170 | A batch of `code_changes`: moved behind others, read, a schema change or `code_conflict` (RT-06.3, RT-06.4) |
| 3 | `part-03-the-editors-half.md` | opus | #1171 | A session on a live document with a text: sending code, receiving it, undoing it (RT-06.7) |
| 4 | `part-04-simulation-with-code.md` | opus | #1172 | Random code edits among the batches of RT-01.1's simulation: every copy equal and the text right after each batch (RT-06.6) |
| 4b | `part-04b-following-what-changed.md` | opus | #1176 | A canvas change on 2,000 tables with code within RT-01.9's 20 ms, proved equal to the whole reading |
| 5 | `part-05-code-on-the-server.md` | opus | #1173 | The server takes and stores code, reads off the request threads, and the pull request ready (RT-06.8) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 The text follows (2026-12-27; the tests of `live_code_tests.rs` have not run yet, CI on the last commit is open)
- [x] Part 2 Typed code (2026-12-27; RT-06.3 and RT-06.4 passed on `6bfcf6ff`; six smaller tests mended after it have not run yet, CI on the last commit is open)
- [x] Part 3 The editor's half (2026-12-27; the tests of `live_code_session_tests.rs` have not run yet, CI on the last commit is open)
- [x] Part 4 The simulation with code (2026-12-28; on `9b3794a7` 999 of the 1,000 runs passed; the fix for the last, seed 951, has not run yet, CI on the last commit is open)
- [x] Part 4b Following only what changed (2026-12-28; all 1,000 runs passed on `45b5f0ca` with both ways compared; CI on the last commit, which changes this file alone, is open)
- [x] Part 5 Code on the server (2026-12-28; on `aae2ff4c` all 1,726 Rust tests passed on Ubuntu and all 802 of the server on PostgreSQL; the pull request is marked ready once every check on the last commit has passed)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/live-code`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the server reads code, everybody else runs what the server made of it: a stored and a sent batch hold the text edits and the schema change as data. Reason: running a batch again (opening a diagram, another server, an editor without the code open) must not need a reader, and must give the same bytes.
- D3 (2026-12-27, adviser): what an editor makes of its own typed code before the server's answer is only for the person to see at once; the confirmed batch takes its place. Reason: two readings of moved text could differ, and every copy has to end equal.
- D4 (2026-12-27, adviser): a diagram whose stored text has errors keeps it (D26). Operations on it change the schema and leave the text; the first code without errors makes both agree again. Until then RT-06.6 does not speak of it, since no batch made that text. Reason: refusing every change would lock such a diagram for all.
- D5 (2026-12-27, part 1): when the reader answers `CannotWrite` for a text without errors, the batch writes the text again from the diagram, without its comments. When the reader fails, the batch fails with `internal` and nothing changes. Reason: RT-06.6 holds after each accepted batch.
- D6 (2026-12-27, part 1): a diagram that no text can say (two tables of one name) has a text with that error, as in the editor today, and keeps its comments. RT-06.6 does not speak of it. When the document is opened again such a text is told from one that somebody typed with errors (D4): following the diagram leaves it as it is. Reason: refusing the second name would go against D26 (both stay, and Issues names them).
- D7 (2026-12-27, part 1): `code_changes` are placed in the text that the operations leave, which is another one than before only after a `document.replace`. They are null without a text and an empty list when the text stays. Reason: a new document whose text is behind is brought in line by its own batch.
- D8 (2026-12-27, part 1): what `LiveCode` keeps only saves reading. After a failure behind the operations, or a batch that brings its `code_changes`, it is dropped, and the next batch reads the text again. Reason: it can never disagree with the document.
- D9 (2026-12-27, adviser, assumed): part 4b is added: a canvas change becomes edits of the text by reading only the blocks it concerns. Reason: at 0.4 s a batch the changes of one large diagram pile up as soon as more than two come in a second, and RT-01.9 allows 20 ms and speaks of ten a second. It comes after the simulation, which then compares it with the whole reading.
- D10 (2026-12-27, part 2): a `batch` of typed code names the sender's batches that were on their way (`own_waiting`), each with its edit of the sender's text. Reason: only so can the server tell where the code belongs, also behind a canvas change whose edit the sender's reader made in another way, and that a batch it stands behind was refused. Nothing more has to be stored.
- D11 (2026-12-27, part 2): what was typed is never dropped (`09-core-interface.md`, How code moves). Text typed in a place that another deleted stays as whole lines; what both replaced in two ways is `code_conflict`; the same change made twice counts once. Reason: half a line would run together with text it was not typed beside, and could read as something else without an error.
- D12 (2026-12-27, part 2): new objects are sent as `created_objects`, each with its kind and what the text calls it, in place of `created_ids`. Reason: the server can meet them in another order, when somebody else made one of them first.
- D13 (2026-12-27, part 2): the first code of a diagram without a text cannot be placed after somebody else's change of the diagram but for its layout, and is refused with `can_be_sent_again`. Reason: no edit says how the writer's text changed, and the server does not have the diagram of the `base_revision`.
- D14 (2026-12-27, part 2): code for a text that is behind the diagram is refused with `conflict`. Reason: taking it would take back what the diagram has; the next batch of operations writes the text again.
- D15 (2026-12-27, part 2): the image's `compressedBytes` from 19,490,000 to 21,560,000, by the rule of its `$comment` (measured plus about 10%, up to the next 10 kB). Reason: the server reads DBML since part 1, 19,598,746 bytes measured on `d57cd22c`.
- D16 (2026-12-27, part 3): an undo of typed code is a batch of `code_changes`, one's own characters moved behind what others typed since, with `reverts`: the step's changes in the form of `changes.revert`. The server takes those back on a copy of the document, reads the text beside that copy and sends the difference to its own. Reason: the text decides, as for any typed code, and still what comes back has the id, the place and the sample data that no text says. A `changes.revert` alone would lose the characters, `code_changes` alone the rest.
- D17 (2026-12-27, part 3): while connected, a change on the canvas gets its edits of the text from the server only; the editor's reader makes them without a connection. No typed code is read until they are here. Reason: two readers would each work for the same edits, and the text would change twice; typed code read before would take the change back.
- D18 (2026-12-27, part 3): code that put other text where somebody else did too is not sent by itself, also when it was never refused. It waits until its person types again. Reason: it would take the place of the other's text without anybody having decided that.
- D19 (2026-12-27, part 3): a batch says `is_code_written_again` when the whole text was written again, and the editor sends `dbml.rewritten`. Reason: comments are gone then (CM-03.7), and nobody would hear why.
- D20 (2026-12-27, part 3): when the text is behind its diagram, the editor of whoever may change the diagram sends a change of nothing as soon as the code is opened, not only with the first code (as D14 has it). Reason: code typed in the old text would meet a text in which nearly every line is another.
- D21 (2026-12-28, part 4): code refused with `can_be_sent_again` is sent again only when a batch came in or an own batch before it went since the last try; else it is refused code as any other, which stays with its person. Reason: nothing else can change the server's answer, and both would go round for ever (found by the adviser).
- D22 (2026-12-28, part 4): each person takes 7 steps in a run of the simulation with code, not 10 as in RT-01.1's, and only one run in ten starts from the text with every kind of object. Reason: with 10 the four tests took 92 s each and the Rust tests 164 s longer than before; with 7 it is 48 s each and 70 s longer.
- D23 (2026-12-28, part 4b): the short way makes no reader of its own. The concerned blocks as they are after the edits, with a short block of names for each table and enum they name, are a small text, which `ReadText` reads and `differing_ids` compares as a whole one. Reason: one mapping, one matching and one comparison for both ways, so they cannot drift apart.
- D24 (2026-12-28, part 4b): the short way is behind the features `live` and `dbml-import` together, so `dbml.wasm` does not have it. Reason: its budget is its size plus 5%, and static mode has no limit of 20 ms.
- D25 (2026-12-28, part 4b): in the core's tests `CodeReader` reads the whole text too after each change that went the short way, and fails when the answer or anything it keeps differs. Reason: so every test that lets a text follow compares both ways, all 1,000 runs of the simulation among them.
- D26 (2026-12-28, part 5): readings have places: as many whole texts at once as the machine has processors less one, at least one, and beside them the same number for operations whose text was read already. Who waits holds no thread. Reason: with one kind of place a change of 8 ms on one diagram would wait up to 0.3 s for the text of another; the second kind still bounds how many threads such changes take, since a few of them read a whole text.
- D27 (2026-12-28, part 5): an app whose version is not the server's cannot join. It gets `reload_needed` with the server's `app_version`, which tells its editor to load the page again and not only the diagram. Reason: every copy writes the first text of a diagram itself, and a tab from before an upgrade would write another one; without the field it would load the diagram and join for ever.
- D28 (2026-12-28, part 5): the first code of a diagram is stored with the text it was placed in (`first_text`), which no editor is told. Reason: a server that was killed and then upgraded would run the batch in the text of a newer writer, and could not open the diagram any more.
- D29 (2026-12-28, part 5): the times of RT-06.8 are judged by medians and in an optimized build, in a step of its own on both databases; the other runs of the test do the same steps on fewer tables. The other two diagrams change ten times a second each, as RT-01.9 has it. Reason: without optimization the reader is many times slower, and one slow moment of a shared runner says nothing of the server; what was slower than the limit is printed.

## Handoff

- Done: all parts, 1 to 5 with 4b. The server takes typed code over the connection, stores it and tells everybody; no editor uses it yet.
  - `sent_batch.rs`: a sent batch has a `SentChange`, operations or code. Code goes the way of operations: known `batch_id`, level, length, run, append, tell. `messages.rs` reads `code_changes` with `own_waiting`, `created_objects` and `reverts`; each kind of batch has only its own fields, else 1008.
  - `BatchContent` (`repository.rs`) has `operations` or `schema_change`, `code_changes`, `is_code_written_again` and `first_text` (D28). `stored_document.rs` runs both kinds without a reader. A batch from before still reads. No migration: it is the JSON of `diagram_batches.batch`, so none of the numbers after 0018 of `email-notifications` is taken.
  - The reader is in the open document, reads with the first batch that needs it (`LiveDocument::follow_code_when_needed`), and starts again after a change of another server.
  - `code_readings.rs` (new): the places for readings (D26).
  - `join` with another `app_version` than the server's gets `reload_needed` with `app_version` (D27).
- Left: nothing in this plan; the adviser merges, ticks the criteria and archives it.
- Changed for people without an editor of live code: a whole document saved over REST while others are connected, whose text does not say what the diagram has, gets its text written again (`live_saving.rs` had expected the old text). That is CM-03.7, as with any other change.
- Measured on `aae2ff4c` through `LiveService::accept`, 2,000 tables in each of three diagrams, optimized but without link-time optimization. One person types a table's new name in its block, its relationships and its group, while the two other diagrams change ten times a second:

  | Batch | SQLite, median | Slowest | PostgreSQL 15, median | Slowest | Limit |
  |---|---|---|---|---|---|
  | The table renamed in the code (39) | 127 ms | 310 ms | 131 ms | 219 ms | 300 ms |
  | A diagram without a text (59, 58) | 1.4 ms | 170 ms | 2.5 ms | 61 ms | 20 ms |
  | A diagram with a text (54) | 9.6 ms | 170 ms | 10.6 ms | 70 ms | 20 ms |
  | The first typed change, which opens the text | 385 ms | | 386 ms | | none |

  - The test judges the medians (D29). Some of the slowest ones are over the limits, and why was not looked into: a slow moment of the runner or of its disk would do it, and so could something of ours.
  - Again on `60bb519b`, where the test counts those over the limit. SQLite: 112 ms (slowest 200), 1.4 ms (3.4) and 8.0 ms (10.8), none over. PostgreSQL: 140 ms (252), none over; 2.8 ms (31), 1 of 64 over; 11.7 ms (91), 2 of 58 over.
  - With the two other diagrams changing without a pause (`70dd60b5`, thousands of batches) the typed change took 268 ms and 290 ms, slowest 347 ms and 367 ms, and theirs at most 13.1 ms, slowest 29 ms.
  - Typing inside one table takes 9.5 ms (`136ce031`).
- Not within 300 ms: the first change after the diagram was opened, and code that takes the whole text, such as a changed enum (part 4b: 0.35 to 0.45 s in the core). An undo of typed code also clones and compares the document: not measured.
- Memory (RT-01.9, at most 10 times the JSON): added up from the measurements of part 4b and `live-server`, not measured here: 1.7 times for the document and 1.4 for the reader.
- Image: 19,923,179 bytes on `12905c44`, with `develop` and this part 20,180,190; the budget of 21,560,000 stays.
- Tests: `tests/live_code.rs` (new; RT-06.3, RT-06.4, RT-06.6, RT-06.7 and RT-04.7 over real sockets), `tests/live_code_speed.rs` (new; RT-06.8, run a second time optimized in the Linux rust job and in the PostgreSQL job, about 3 minutes each for the build), `tests/live_order.rs` (RT-04.9 with code among the batches of two servers), unit tests in `code_readings.rs`, `stored_document.rs`, `messages.rs` and `recent_batches.rs`.
- Killed server: the test reads and types on through a second server on the same database that never wrote the document; it does not end a process.
- Criteria whose Rust tests are there: RT-06.3, RT-06.4, RT-06.6, RT-06.7, RT-06.8. RT-06.3 names Playwright and RT-06.4 what a person sees too, which `live-editor` adds.
- Part 4b's CI: `rust (windows-latest)` passed on `12905c44`, which has the code of `45b5f0ca`; nothing was to mend.
- For `live-editor`:
  - `reload_needed` with `app_version` means the page, not only the diagram, has to be loaded again.
  - A refused undo has no `user_id` from the server: the editor adds it.
  - The code view asks for the code again after `live.start` when the diagram has a text; `live.waiting` has `has_unsent_code` for the save status of RT-06.2, and `not_applied` has `is_code_kept` to tell refused code, which stays, from a refused undo.
  - Two development builds of one version cannot be told apart by `app_version`.
- Decisions: D26 to D29.
- Files: `crates/dbtablesketch-server/src/features/live/`, its tests above, `examples/live_batch_speed.rs`, `crates/dbtablesketch-core/src/live/` (`live_document.rs`, `live_code.rs`, `typed_code.rs`), `examples/large_text/`, `.github/workflows/ci.yml`, `scripts/ci/server-tests-on-both-databases.ts`, `06-data-model.md`, `09-core-interface.md`.
- Open questions: none.
