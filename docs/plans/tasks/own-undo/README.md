# own-undo Undo of one's own steps (#1054)

Today an undo step is a list of functions that hold list positions and work only newest first. This task makes each step data (the id, the field, the value before and after), so that a step can be taken back after another person's change came in between. There is no live connection yet: tests play the other person. It covers RT-05 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue own-undo part N from docs/plans/tasks/own-undo/README.md.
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
| Worktree | `worktrees/own-undo` | 2026-12-27 |
| Branch | `feat/own-undo` from `origin/develop` at `c710327f`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1054] summary` | 2026-12-27 |
| Pull request | #1117 (draft; part 5 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1054 (RT-05); part sub-issues #1112 to #1116 (label `part`) | 2026-12-27 |
| Criteria | RT-05.1 to RT-05.7; RT-05.1 and RT-05.5 are ticked only after `live-editor`, which brings the other person into the editor (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/own-undo`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1054] merge develop into feat/own-undo"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/own-undo/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The server is not part of this task: nothing in `crates/dbtablesketch-server/` changes.
- The TypeScript core gets nothing new (CR-04, `09-core-interface.md`, Temporary TypeScript core); the conformance suite still has to pass on both.
- `core.wasm` is nearly at its budget (451,677 of 452,000 bytes gzip on 2026-12-27). Generic code is compiled once for each type it is used with, so keep the generic part thin and the rest on `serde_json::Value` or on one enum.
- No history test from before is changed to make it pass (RT-05.7). A test of the recorder's inner shape may move to the new shape, named in Handoff.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-changes-as-data.md` | opus | #1112 | The recorder keeps data; undo and rollback run on it, nothing else changes |
| 2 | `part-02-fields-of-ones-own.md` | opus | #1113 | Undo of a changed object after somebody else's change (RT-05.2) |
| 3 | `part-03-what-came-and-went.md` | opus | #1114 | Undo of adding and of deleting (RT-05.3, RT-05.4) |
| 4 | `part-04-whole-steps-and-redo.md` | opus | #1115 | Restore, import and dialect change all or nothing, redo as data, random steps (RT-05.5, RT-05.6) |
| 5 | `part-05-speed-size-and-texts.md` | opus | #1116 | The budgets, the editor's notices and the pull request ready (RT-05.7) |

## Status

- [x] Plan drafted 2026-12-27.
- [x] Part 1 Changes as data (2026-12-27; CI on its commit is still open)
- [x] Part 2 Fields of one's own (2026-12-27; CI on its commit is still open)
- [x] Part 3 What came and went (2026-12-27; CI on its commit is still open)
- [x] Part 4 Whole steps and redo (2026-12-27; CI on its commit is still open)
- [ ] Part 5 Speed, size and texts (notices written; the speed against `76ffc83c` is measured in CI,
  with a step in the rust job that goes out again before the pull request is ready)

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/own-undo`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the names of `09-core-interface.md` are used: the operation `changes.revert { changes, mode }`, a change `{ id, field, before, after }`, the failure `conflict` with `details.user_id`. Reason: the server and the live editor build on them.
- D3 (2026-12-27, adviser): the core gives ids and codes, never a person's name or a sentence with one; the editor makes the text. Reason: the core does not know who is connected.
- D4 (2026-12-27, part 1): `coreGzipBytes` goes from 452,000 to 454,000. The recorder as data
  first took 453,949 to 454,011 bytes; one enum for all objects and shared changes of color, group
  and schema brought it to 453,140, 1,463 more than before (451,677). Reason: each change keeps the
  value after it too, which parts 2 to 4 need (owner, 2026-12-24: raise only after making it small).
- D5 (2026-12-27, part 1): a change of a table keeps only the table's own fields
  (`Table::own_fields`), with columns, indexes, checks and sample data left out, since those change
  on their own. Reason: less memory, and somebody else's new column is no change of the table's name.
- D6 (2026-12-27, part 2): `coreGzipBytes` goes from 454,000 to 464,000. `core.wasm` is 462,794
  bytes gzip, 9,654 more than after part 1: about 6,400 for undo that compares, 3,200 for the
  operation `changes.revert` (463,725 before its reader was made smaller). Reason: the live editor
  needs both, and every static undo runs the first (owner, 2026-12-24).
- D7 (2026-12-27, part 2): a change of `changes.revert` also has `kind`, and one of an object that
  came or went `parent_id` and `position` (D2 named only `id`, `field`, `before`, `after`). Reason:
  without the kind every change would look through the whole document, and without the place an
  object cannot come back. `09-core-interface.md` says so.
- D8 (2026-12-27, part 2): a position in a list is a value like any other: a move goes back only
  while the object is where the move put it. So a column that somebody else added in front keeps a
  moved column where it is. Reason: RT-05.2's rule, and the wire has only the position.
- D9 (2026-12-27, part 3): `coreGzipBytes` goes from 464,000 to 472,000. `core.wasm` is 470,919
  bytes gzip, 8,125 more than after part 2 (472,048 before one map of ids and the check of the
  changes on JSON made it smaller). Reason: RT-05.3 and RT-05.4 need it (owner, 2026-12-24).
- D10 (2026-12-27, part 3): an undo while nobody else changed the document since it was opened
  rolls the step back as before part 2 and compares nothing. Reason: nothing came after the step,
  and RT-05.7 asks for the same undo and the same time in static mode.
- D11 (2026-12-27, part 3): moving an added object is no change of it: it goes with the place
  somebody gave it. Reason: D26, "the last stays, nobody needs to be told".
- D12 (2026-12-27, part 3): a column that comes back while its enum is gone gets the diagram's
  default column type and no default value. Reason: an enum in use cannot be deleted, so there is
  no delete to follow, and the file must name nothing that is gone.
- D13 (2026-12-27, part 3): an object of which one id (its own, or one of its columns, indexes or
  checks) is in the document again stays away whole. Reason: the adviser's rule that no id is there
  twice; a table without some of its columns would be neither the old one nor the new one.

- D18 (2026-12-27, part 5): a refused undo or redo of a step that goes back only whole has
  `details.whole`, `diagram` for a restore and `step` for an import or a dialect change. Reason: the
  id alone does not tell a restore from a dialect change, nor an imported table that stays from an
  added one, and their notices differ (RT-05.3, RT-05.5).
- D19 (2026-12-27, part 5): the notice of a refused restore takes the name of the version tagged
  before it from its caller, and nobody gives one yet. Reason: only `live-editor` can meet this
  refusal, and with it the tag before a restore is always made (RT-07.6).

## Handoff

- Done: part 4. Restore, an import and a dialect change go back whole or not at all (RT-05.5, core
  side), and a redo takes back what its undo did (RT-05.6).
  - `editing/history.rs`: an entry has `changes` (what the next turn takes back), `mode` and
    `other_batch_count`; no operations and no created ids. `take_next(direction)` and
    `turned(entry, direction)` serve both ways. `last_other` says who came last.
  - `editing/apply.rs`, `turn_step`: undo and redo are one function. Without a batch of others since,
    `turn_back` takes the changes back and compares nothing (D14); else `revert_changes`. Both give
    the changes for the way back.
  - Restore: `DiagramValue::Whole` holds the document before and none after, so there is no second
    copy, and any batch since is a `conflict` with `details.id` the diagram's and `user_id` whoever
    came last.
  - `editing/list_change.rs`: `ChangeRecorder::change_list`, which typed code goes through (D15).
    `SchemaChange::apply` uses the same code and gives no inverse any more.
  - `redo` answers `not_restored` as `undo` does. A redo that finds nothing left fails with
    `conflict` and is passed over.
- CI on part 3's last commit (`15410b56`): 60 checks passed, `rust (ubuntu-latest)` with the tests of
  part 3 and the type files written by hand, and `server e2e` among them. Only `acceptance` was still
  running when part 4 pushed. Nothing had to be fixed. Its undo speed is in the log of job
  160874316395.
- Not run yet (no tests on the laptop): the whole suite on this change, and the new
  `editing/whole_steps_tests.rs`, `editing/random_steps_tests.rs` (60 seeds, alone and with Omar in
  between; each seed and step is printed, so the last one printed is the one that failed),
  `code_mode/own_steps_tests.rs` and the tests in `editing/list_change.rs`. `RedoResult.ts` and
  `NotRestoredRelationship.ts` were written by hand (CR-03.13 says whether they are right).
- Run here: `bun run check`, `cargo clippy` with each set of features, `cargo fmt --check`.
- Tests of the inner shape that moved: in `history.rs` the helper `entry` and two tests use the new
  names; in `schema_change.rs` the test of a change between two schemas no longer checks the inverse
  (`list_change.rs` and code mode's undo tests do). In `import/tests.rs` only a comment changed.
- Size: `core.wasm` is 470,549 bytes gzip, 370 less than after part 3 (473,702 before the list code
  was shared), so `coreGzipBytes` stays at 472,000.
- Memory: a step that deletes 2,000 tables of 10 columns with 1,999 relationships keeps about 8 MB,
  computed for a 64-bit build and not measured: columns 4.8 MB (240 bytes each), their texts 1 MB,
  the list of changes 0.7 to 0.9 MB (112 each), tables 0.6 MB (288 each), places and relationships
  0.4 MB each and their texts 0.3 MB. It is less in WebAssembly, where pointers are half as long. An
  undone step now keeps as much for redo, where it kept only the operations before; never both. The
  history still keeps at most 500 steps.
- Checked by the adviser on part 4 (2026-12-27): read from its commit; the tests of part 3 passed in CI, those of part 4 had not run yet.
- Left: part 5.
- For part 5:
  - An undo in static mode now copies each change for redo, which the roll back did not. The line
    "roll back" of `undo_speed` measures that (`turn_back`), so it is what RT-05.7 is about. If it is
    more than 10% over `76ffc83c`, that copy and putting deleted tables in at position 0 one by one
    are the places to look. From part 3's notes: the undo took 11.9 ms before part 1 and the roll
    back 13.3 ms after part 2, on two different runs, so measure the code from before part 1
    (`76ffc83c`) and the new one in one CI run.
  - The names in `not_restored` are null for most relationships, and the editor no longer has the
    relationship, so its notice may need the two tables' names too. A redo can answer it too.
  - `conflict` for a refused Restore has the diagram's id, no `kind`.
- For `live-editor`: `changes.revert` itself does not answer `not_restored`, and a Restore cannot be
  sent as one (`write_changes` gives none for a whole document). The operation's text of an import
  is no longer read by a redo, so no test compares it with the typed paste; whoever sends it to
  others needs one. A `document.replace` of somebody else does not bring its DBML text along.
- Decisions: D1 to D17.
- Files: `crates/dbtablesketch-core/src/editing/` (`apply.rs`, `history.rs`, `revert.rs`,
  `changes.rs`, `change_recorder.rs`, `list_change.rs` and the tests), `src/code_mode/`
  (`document_change.rs`, `schema_change.rs`, `code_requests.rs`, `own_steps_tests.rs`),
  `src/operations/document_operations.rs`, `src/protocol/request_types.rs`,
  `examples/undo_speed.rs`, `packages/core-protocol/src/generated/`, `docs/plans/09-core-interface.md`.
- Open questions: none.
