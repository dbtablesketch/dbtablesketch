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
- [ ] Part 3 What came and went
- [ ] Part 4 Whole steps and redo
- [ ] Part 5 Speed, size and texts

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

## Handoff

- Done: part 2. An undo leaves what somebody else changed since (RT-05.2).
  - `editing/revert.rs`: `Revert` (`new`, `take_back` for each change newest first, `keep`,
    `finish`) and `revert_changes(document, changes, mode)` for a whole step; `RevertMode` is
    `Fields` or `Whole`. An object that still equals `after` goes back whole without JSON; else its
    fields one by one. A field that stays also stays for the older changes of the step.
  - `undo_all` is now only for rolling back what nothing came after.
  - The operation `changes.revert` is in `operations/revert_operations.rs`; it reads its changes with
    `read_change` of `editing/change_json.rs`. `write_changes` there makes them from a step, for the
    live editor; nothing in `core.wasm` calls it yet. It gives none for a whole document
    (`DiagramValue::Whole`), which an undo still takes back without comparing: part 4.
  - The other person: `Core::apply_batch_of(user_id, operations, created_ids, environment)`
    (`editing/other_batch.rs`). `History` keeps who touched each id last (`note_other`, `other_of`).
  - With nothing left, `undo` fails with `conflict` and `details` `{ id, user_id }`, sends `history`
    and has dropped the step. A step that went back in part gives the DBML text to the reader.
- Numbers: on the laptop, in one run of `undo_speed` with both in turns, undoing the delete of 2,000
  tables takes 16.6 to 17.3 ms and the plain roll back 16.1 to 16.5 ms, so 3 to 5% more. On the
  Ubuntu runner, before part 1: undo 11.9 ms, whole requests 1,909 / 73.8 / 1,912 ms. Part 2's push
  stopped the job on `effe12e9` (after part 1) before it had any. Part 3 reads the step "Undo speed
  of the native core (RT-05.7)" of the job `rust (ubuntu-latest)` on part 2's commit: its line "roll
  back" is the way of part 1 and "recorder undo" the undo of today.
- CI on part 1's last commit (`effe12e9`): e2e (app 6/6) failed in NV-08.2 and was flaky in NV-08.3
  (`switch-diagram.spec.ts`), both races of the test with the command palette, not of undo. Part 2
  made the tests wait for the palette. `rust (ubuntu-latest)`, which runs part 1's tests, had not
  finished; every other check passed.
- Not run yet (no tests on the laptop): `editing/own_undo_tests.rs`, the check "RT-05.2
  changes.revert" of the conformance suite (`revert-checks.ts`, skipped by the TypeScript core), the
  new operation in `every_operation_tests.rs`, `operation_payloads.rs` and `link_patch_tests.rs`.
  The three new files in `packages/core-protocol/src/generated/` and the changes of `Operation.ts`
  and `PatchApplyPayload.ts` were written by hand, since the generator is a `cargo test`: the CI step
  "Protocol types match their Rust source (CR-03.13)" says whether they are right.
- Checked by the adviser on part 2 (2026-12-27): read from its commits; its tests and those of part 1 had not finished in CI yet.
- Part 3 first added the check "RT-05.2 changes.revert" to `passing-checks.txt`, which CI asked for.
- Left: parts 3 to 5.
- For part 3: `rest_of_object` lets an object that came go, and one that went come back, as long as
  what holds it is there; nothing is compared yet. A place that somebody changed stays, and is
  removed at the end when its object is gone (`leave_no_place_without_object`). Undone fields can
  name what is gone since: a table's `group_id` and `schema_id`, a column's enum, and also the
  column in an index's `parts`, a relationship's ends and the `columns` of sample data. Nothing
  checks an object of `changes.revert` against the rules beyond its types, so the check that the
  document still reads has to cover the operation too.
- For part 4: `Change::reversed` gives the change of a redo. Redo still replays the operations, also
  after an undo that went back in part. `mode` `whole` works for everything but `Whole`.
- For `live-editor`: a `document.replace` of somebody else does not bring its DBML text along.
- Decisions: D1 to D8.
- Files: `crates/dbtablesketch-core/src/editing/` (`revert.rs`, `change_json.rs`, `other_batch.rs`,
  `own_undo_tests.rs`, `changes.rs`, `change_recorder.rs`, `history.rs`, `apply.rs`),
  `src/operations/revert_operations.rs`, `operation_types.rs`, `examples/undo_speed.rs`,
  `packages/core-protocol/`, `performance-budgets.json`, `docs/plans/09-core-interface.md`.
- Open questions: none.
