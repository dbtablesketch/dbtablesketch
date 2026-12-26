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
- [ ] Part 2 Fields of one's own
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

## Handoff

- Done: part 1. An undo step is a list of `Change` (`editing/changes.rs`), no closures are left.
  - `Change::Object(ObjectChange)`: `owner`, `before`, `after`, `position_before`,
    `position_after`. Came: no `before`; went: no `after`; changed or moved: both, with own fields
    only. The objects are typed, in the enum `DocumentObject`.
  - `Change::Place` (layout entry), `Records` (a table's whole sample data), `Cell` (one cell),
    `Diagram` (name, description, settings, dialect, or the whole document).
  - Every place is an id with the position it had: `find_object` looks there first, then in the
    list. When the object or its owner is gone, the change is passed over.
  - A move (`column.move`, `index.move`, `group.move`) is one change with two positions, no longer
    a removal and an insertion.
  - `ChangeRecorder`: `insert_at`, `remove_at`, `replace_at`, `change_at`, `move_to`, `set_place`,
    `remove_place`, `replace_records`, `replace_cell`, `replace_value`, `roll_back`,
    `into_changes`. The fields `undo_steps` of `BatchResult` and `HistoryEntry` kept their names,
    so no test from before was changed.
- Numbers (Ubuntu runner, release, median of 20, 2,000 tables of 10 columns):
  before (commit `76ffc83c`), recorder alone: delete 24.7 ms, undo 11.9 ms; whole requests: delete
  1,909 ms, undo 73.8 ms, redo 1,912 ms (`objects.delete` looks at every id before each table).
  `core.wasm` before: 451,831 bytes gzip on CI. After, built on the laptop: 453,140.
  After: the step "Undo speed of the native core (RT-05.7)" of the `rust (ubuntu-latest)` job on
  part 1's commit. Part 2 reads it first: undo may take at most 10% longer.
- Not run yet (no tests on the laptop): the four tests of `editing/changes_tests.rs`, and every
  history and conformance test on the new recorder. CI on part 1's commit runs them; part 2 begins
  with its check runs and fixes what failed.
- Checked by the adviser on part 1 (2026-12-27): read from its commits; none of its tests had run yet, CI on its commit was still open.
- CI on part 1's last commit (`effe12e9`): e2e (app 6/6) failed in NV-08.2 and was flaky in NV-08.3
  (`switch-diagram.spec.ts`), both races of the test with the command palette, not of undo. Part 2
  made the tests wait for the palette.
- Left: parts 2 to 5.
- For part 2: a changed object has all its own fields in `before` and `after`, also those the step
  did not change. Compare the two to find the step's fields, then compare `after` with the document.
  `take_back` in `ObjectChange` puts the whole `before` back today, which is right only while nobody
  else edits. A column's `checks` are among its own fields. `core.wasm` has 860 bytes left.
- Decisions: D1 to D5.
- Files: `crates/dbtablesketch-core/src/editing/` (`changes.rs`, `change_recorder.rs`,
  `changes_tests.rs`), `examples/undo_speed.rs`, `.github/workflows/ci.yml`,
  `performance-budgets.json`, every operation in `src/operations/`.
- Open questions: none.
