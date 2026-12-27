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
- [ ] Part 2 Typed code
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

- Done: part 1. The DBML text of a `LiveDocument` follows each batch of operations.
  - `LiveDocument::follow_code(make_id)` turns it on and reads the text. Without it a document with a text takes only batches that bring `code_changes`, and a `document.replace` alone. The server does not call it yet (part 5), so it still refuses other batches on a diagram with a text; its core is built with `dbml-import` now.
  - `LiveBatch::code_changes` (given) and `RunBatch::code_changes` (made): D7. The size limit of `run_within` counts the text.
  - `live/live_code.rs`: `LiveCode` with `open`, `follow`, `follow_new_document` and `forget`, on `CodeReader` with `know_diagram` in place of a schema in JSON. `code_mode/known_document.rs` came out of `CodeSession`, which uses it too.
  - The names on the wire are in `09-core-interface.md`, Live editing.
- Measured on CI's Ubuntu runner: 2,000 tables, 1.44 MB of text, 10.95 MB of JSON, 100 runs each (`cargo run --release -p dbtablesketch-core --example live_code_speed`):

  | Step | Median | Slowest | Limit |
  |---|---|---|---|
  | Opening (`follow_code`, one run) | 114 ms | | |
  | Typed change inside one table | 0.2 ms | 0.6 ms | 300 ms (RT-06.8) |
  | Typed change that takes the whole text (a sticky note) | 130 to 141 ms | 158 ms | 300 ms (RT-06.8) |
  | Batch: a table moved | 5.9 ms | 11.7 ms | 20 ms (RT-01.9) |
  | Batch: a column renamed | 411 ms | 494 ms | 20 ms: missed |
  | Batch: a table renamed | 408 ms | 449 ms | 20 ms: missed |
  | Batch: a table added | 419 ms | 475 ms | 20 ms: missed |
  | The same batches on a copy without a reader | 0.3 to 4.6 ms | 9.1 ms | |

  The whole-text case was measured with a sticky note, not with a renamed table as the part file says. The reader keeps 15 MB, 1.4 times the JSON, and needs 54 MB at most while it reads (RT-01.9 allows 10 times for the open document).
- Following a change reads the whole text before and after it and compares both schemas. Keeping the tree from one batch to the next saved only about 65 ms and took 25 MB more, so it is not kept.
- Tests: `live/live_code_tests.rs`, written and checked by clippy only. No test of this part has run anywhere yet; CI on this commit is open, and on `064315ed` the Rust jobs had not finished. Part 2 reads the check runs first and fixes what failed.
- Local checks: `cargo clippy` and `cargo fmt --check` pass. `bun run check` stops at the type check of `apps/web`, since the WebAssembly modules are not built in this worktree; no TypeScript changed.
- Sizes on `064315ed`: `core.wasm` 470,677 bytes gzip (19 more than on `e03c0e01`), `dbml.wasm` 401,114 (149 more). The commit after it takes the cause in `dbml.wasm` out again, which the `wasm` job has to show. `live_batch_speed` was not run again. The image's budget is checked by the Docker workflow.
- Checked by the adviser on Part 1 is checked from its code, Status and Handoff; its tests had not run when part 2 began.
- CI on `d57cd22c`: two tests of part 1 were wrong (an enum value without its comment, an id for half a table) and the image was over its budget (D15); both mended. `dbml.wasm` is back at 400,967 bytes.
- Part 2 is under way: its code and tests are pushed to be run by CI, and `live-code-timing.yml` measures it and is taken out again.
- Left: parts 2, 3, 4, 4b and 5.
- For part 2: typed code goes through the same `CodeReader`. After `open` or `follow` in the state `Follows` its last reading is the document. In the state `HasErrors` the reader is empty, so give it the diagram first (`start_reader`).
- For part 3: when a batch wrote the whole text again (D5, CM-03.7) nothing in it says so; an editor that wants to warn that the comments are gone needs a field for it.
- Decisions: D1 to D8.
- Files: those above, `examples/large_text/mod.rs` (the text of `dbml_speed`, shared now), `examples/live_code_speed.rs`.
- Open questions: none. A batch that changes the schema of a 2,000-table diagram with code takes about 0.4 s; part 4b is for it (D9).
