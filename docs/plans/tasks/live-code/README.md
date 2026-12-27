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
- [ ] Part 3 The editor's half
- [ ] Part 4 The simulation with code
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

## Handoff

- Done: parts 1 and 2. The server's `LiveDocument` takes typed code; nothing calls it yet.
  - `LiveDocument::run_typed(TypedBatch, make_id, most_bytes)` (server, needs `follow_code`): moves the code, reads it, changes the schema or gives `BatchFailure::CodeConflict`. A refusal changes nothing.
  - `LiveDocument::run_code(CodeBatch)` (every other copy, no reader): makes `RunBatch::schema_change` (`TypedChange`, the type on the wire) and `code_changes`. A `RunBatch` of operations has `schema_change: None`.
  - `live/moved_code.rs`: `move_code`, by places in UTF-16 units alone (D10, D11). `live/typed_code.rs`: the types on the wire and who is the reason. `live/created_objects.rs`: `name_created_objects` (D12).
  - `WrittenFields::names` (new, stored in `written_fields`): the names that came, went or changed, for `details.object`.
  - `sent_batch.rs` on the server already turns a `CodeConflict` into a `refused` with `code_conflict`.
  - The rules and names on the wire are in `09-core-interface.md`, Live editing, from **Code** on.
- Measured on CI's Ubuntu runner: 2,000 tables, 1.44 MB of text, 100 runs each (`cargo run --release -p dbtablesketch-core --example live_code_speed`):

  | Step | Median | Slowest | Limit |
  |---|---|---|---|
  | Typed change inside one table (the reader alone) | 0.2 ms | 0.5 ms | 300 ms (RT-06.8) |
  | Typed name of a table, in its block, `Ref` lines and group (`run_typed`) | 145 ms | 158 ms | 300 ms (RT-06.8) |
  | The same on a copy without a reader | 2.0 ms | 2.5 ms | |
  | Batch: a table moved | 4.3 ms | 7.1 ms | 20 ms (RT-01.9) |
  | Batch: a column renamed, a table renamed, a table added | 359 to 371 ms | 407 ms | 20 ms: missed, part 4b |

  When new objects come in another order than the sender met them (D12), the text is read twice: not measured, about 130 ms more.
- Sizes on `6bfcf6ff`: `core.wasm` 470,677 and `dbml.wasm` 400,967 bytes gzip, neither grown by this part; the image 19,611,057 (12,311 more than on `d57cd22c`), budget 21,560,000 (D15).
- CI on `6bfcf6ff`, read before the last commit: 1,576 of 1,582 Rust tests passed, among them both of RT-06.3 and both of RT-06.4. What failed and was mended after it, so has not run again:
  - `typed_code_tests.rs`: `code_that_mends_a_text_with_errors_makes_both_agree_again`, `code_with_errors_of_its_own_is_nobody_elses_fault`, `the_first_code_after_a_change_of_the_diagram_has_to_be_sent_again`, `two_people_who_type_the_first_code_both_keep_it` (mistakes in the tests) and `typed_code_that_makes_the_document_too_large_changes_nothing` (a real one: code that changes no object gave places to objects without one). `same_moment_tests.rs`: `a_batch_tells_the_names_that_came_went_and_changed` (the test).
  - CodeQL: two tests put a user id in a panic's message. `js`: the workflow that measured, taken out again.
  - `server e2e` was still running.
- CI on `d57cd22c` (part 1): two wrong tests and the image's budget, mended in `3ca728c3`.
- Local checks: `cargo clippy` (also without features, and with `live` or `dbml-import` alone) and `cargo fmt` pass. `bun run check` was not run: it stops at the type check of `apps/web`, since the WebAssembly modules are not built in this worktree; no TypeScript changed.
- Checked by the adviser on Part 2 is checked from its Status, Handoff and commits; its last fixes had not run when part 3 began.
- Left: parts 3, 4, 4b and 5.
- For part 3:
  - The editor sends `own_waiting` with each batch of code, also for its waiting canvas changes, with the edit its own text got; and `created_objects`, from `name_created_objects` with the ids its reader was given. `moved_code.rs` and `created_objects.rs` are built with `dbml-import` only: lift that where the editor's core needs them, and look at the size of `core.wasm`.
  - `can_be_sent_again`: move the code behind the batches received since and send it again, without telling the person.
  - A text that is behind its diagram takes no code (D14): send a batch of operations first, which writes it again.
  - New objects get their places from the server, which does not know the sender's grid or whether comments are shown, so a new table can move a little when its batch comes back.
  - When a batch wrote the whole text again (D5, CM-03.7) nothing in it says so; an editor that wants to warn that the comments are gone needs a field for it.
- For part 5: `messages.rs` has to read `own_waiting` and `created_objects` beside `code_changes` (and no `created_ids` there), and `EarlierCode` needs the stored `code_changes` and `batch_id` of each batch after the `base_revision`. The first code of a diagram needs one version of the writer everywhere (`09-core-interface.md`): decide what an editor of an older version gets, for example `reload_needed` by the `app_version` of `join`.
- Decisions: D10 to D15.
- Files: in `crates/dbtablesketch-core/src/live/`: `moved_code.rs`, `typed_code.rs`, `created_objects.rs`, `typed_code_tests.rs` (new), `live_code.rs`, `live_document.rs`, `written_fields.rs`; `examples/live_code_speed.rs`; `crates/dbtablesketch-server/src/features/live/sent_batch.rs`; `performance-budgets.json`; `09-core-interface.md`, `06-data-model.md`.
- `develop` was merged in at the end of part 2; the only conflict was the comment of `performance-budgets.json`.
- Open questions: none.
