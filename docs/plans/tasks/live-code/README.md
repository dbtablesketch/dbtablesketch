# live-code The server's DBML text (#1055)

The second of three tasks that let several people edit one diagram (decision D26), server mode only. The server keeps the DBML text of a live diagram: a change on the canvas becomes edits of the text, typed code becomes a change of the schema, each in one batch. No editor connects yet: `live-editor` comes after it. It covers RT-06.3, RT-06.4 and RT-06.6 to RT-06.8 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is six parts, 4b among them. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-code part N from docs/plans/tasks/live-code/README.md.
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
- [ ] Part 4b Following only what changed
- [ ] Part 5 Code on the server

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

## Handoff

- Part 4b is under way: the short way is written and lints clean (`dbml/edits/follow_blocks.rs`), its tests and its times come from CI. `.github/workflows/live-code-timing.yml` is there for the measurement only and goes again.

- Done: parts 1 to 4.
  - `live/code_simulation_tests.rs` (new): four tests of 250 runs, seeds 0 to 999, three people who type, draw beside open code or draw with it closed. It drives the `Simulation` of `simulation_tests.rs`, whose parts are `pub(super)` now. After each batch the server's text is read beside its diagram; at the end all copies, every screen and a copy without a reader are equal. A diagram without a text keeps none in the runs where nobody types (a fifth of them).
  - A failing test names every seed that failed and prints what happened in the two shortest rows. `LIVE_RUN_SEED=<seed>` runs one alone.
  - `simulated_network.rs`: the editors read in a worker beside the core (`start_reading`, `finish`), so a batch can come in while one reads; `type_in_places`, `take_unsent_code_away`, `Server::refuse_place`.
  - RT-06.3's test of `typed_code_tests.rs` has three people.
- Mended, each with a test of its own:
  - `moved_code.rs`, `span_behind`: a later batch that deletes across an end of the text left alone cuts it (from the adviser's reading of part 2).
  - `own_code.rs`, `send_code_again`: D21 (from the adviser's reading of part 3). The simulation fails when the same try is sent twice in one connection.
  - `live_session.rs`, `take_in_run`: typed code that ran again with another result counts as unread, so the server's reading always takes its place. Before, a place that another's undone code had given could be missing in one copy (seed 40 of part 3's test).
  - `live_code_session.rs`, `TextLayer::removed_text`: an own `document.replace` without a text, still waiting, lost the server's text in front of it; the next edits did not fit.
  - `live_text.rs`, `note_turned_step`: undo and redo of code count only what others did as `since`. Before, sample data that came into a block stayed behind when a redo deleted the block.
  - `code_reader.rs`, `write`: after a text with errors the next change starts from the diagram's schema, not from what that text seemed to say (two schemas of one name mixed their tables). Code mode in the browser has this too.
  - `live_document.rs`, `run_checked`: a `document.replace` beside other operations is `unsupported` on the server also when only the document before it has a text, as in every editor (seed 951).
  - `code_requests.rs`: code typed and taken away again counts as saved also while the server's text has errors. No test of its own.
- CI on `9b3794a7`: all passed but the Rust jobs on Ubuntu and Windows, for seed 951 alone, and `server e2e`, which was still running when this was written. The Rust job on Ubuntu took 289 s for its tests, 219 s on `f6a74ad7`.
- **Not run yet**: `a_document_beside_other_operations_is_refused_also_when_only_the_one_before_has_a_text`, and all 1,000 runs with the fix for seed 951. A server that refuses such a batch can change the row of other seeds.
- Local checks: `cargo clippy` for the workspace and for the core without features, with `dbml-import` and with `live,dbml-import`; `cargo fmt --check`. `bun run check` was not run: no TypeScript changed.
- Measured in part 2 on CI's Ubuntu runner, not again since: 2,000 tables, 1.44 MB of text, 100 runs each (`cargo run --release -p dbtablesketch-core --example live_code_speed`):

  | Step | Median | Slowest | Limit |
  |---|---|---|---|
  | Typed change inside one table (the reader alone) | 0.2 ms | 0.5 ms | 300 ms (RT-06.8) |
  | Typed name of a table, in its block, `Ref` lines and group (`run_typed`) | 145 ms | 158 ms | 300 ms (RT-06.8) |
  | The same on a copy without a reader | 2.0 ms | 2.5 ms | |
  | Batch: a table moved | 4.3 ms | 7.1 ms | 20 ms (RT-01.9) |
  | Batch: a column renamed, a table renamed, a table added | 359 to 371 ms | 407 ms | 20 ms: missed, part 4b |

  An undo of typed code clones and compares the whole document on the server besides: not measured.
- Checked by the adviser on Part 4 is checked from its Status, Handoff, commits and code; all 1,000 runs passed on `8dba3291`.
- Left: parts 4b and 5.
- For part 4b:
  - The simulation is the proof: let `check_text` of `code_simulation_tests.rs` compare the edits of the short way with those of the whole reading, or run both.
  - While a text has errors (two tables of one name) the reader starts from the diagram's schema, and an object is found by its name alone. The short way has to leave such texts to the whole reading.
- For part 5:
  - `messages.rs` has to read `own_waiting`, `created_objects` and `reverts` beside `code_changes` (and no `created_ids` there); `EarlierCode` needs the stored `code_changes` and `batch_id` of each batch after the `base_revision`. The `batch` message and the stored batch need `is_code_written_again`.
  - A `reverts` that is no `changes.revert` fails with `invalid_op`; its length counts to the limit of a batch.
  - A refused undo has no `user_id` from the server: the editor adds it.
  - The first code of a diagram needs one version of the writer everywhere. This half compares nothing: an editor of another version would place its code in another text, be refused or end unequal. Part 5 decides by the `app_version` of `join`, for example `reload_needed`.
  - The simulation never doubles a message of code within one connection, only after a lost one: each refusal has to be the answer to one try, so the server answers every message of code once.
- For `live-editor`: the code view asks for the code again after `live.start` when the diagram has a text; `live.waiting` has `has_unsent_code` for the save status of RT-06.2, and `not_applied` has `is_code_kept` to tell refused code, which stays, from a refused undo.
- Decisions: D21 and D22.
- Files: in `crates/dbtablesketch-core/src/`: `live/code_simulation_tests.rs` (new), `live/simulated_network.rs`, `live/simulation_tests.rs`, `live/live_code_session.rs`, `live/live_session.rs`, `live/own_code.rs`, `live/moved_code.rs`, `live/live_document.rs`, the tests beside them, `code_mode/code_reader.rs`, `code_mode/code_requests.rs`, `code_mode/code_session/live_text.rs`; `docs/plans/09-core-interface.md`.
- Open questions: none.
