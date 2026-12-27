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

## Handoff

- Done: part 3. Undoing an added object leaves it when somebody changed it or something of theirs
  names it (RT-05.3), and undoing a delete brings back what still fits (RT-05.4).
  - `editing/revert.rs`: `revert_with` takes all changes back, looks at the result, and takes them
    back once more without what turned out to stay (`Refusals`), until nothing new stays. A failure
    leaves the document as it was. `revert_changes(document, &changes, mode)` gives `Reverted`
    (`is_complete`, `not_restored`).
  - `editing/revert_fit.rs`: `visit_misfits` finds everything that names an object that is gone;
    `make_fit` lets an added object stay for it, or clears it in what came back.
  - `editing/change_checks.rs`: what `changes.revert` would put back is checked against the file
    format, and fails with `invalid_op`.
  - `undo` answers `not_restored: [{ id, name }]` when relationships stayed away. `conflict` has
    `details.kind` only for an added object that stays (RT-05.3's text), else `id` and `user_id`.
  - An id is never there twice after an undo or a `changes.revert` (adviser's message to part 3):
    tables, columns, indexes, checks, and the checks inside a column's fields.
- CI on part 2's last commit (`38047b98`): `rust (ubuntu-latest)` ran the tests of parts 1 and 2 (1,215
  passed) and found the hand-written protocol types right; its conformance step failed only since
  the check "RT-05.2 changes.revert" was not in `passing-checks.txt`. Part 3 added it in a commit of
  its own. `server e2e` had not finished; every other check passed.
- Numbers of that job (Ubuntu runner, medians): delete 30.0 ms, roll back 13.3 ms, undo with
  comparing 14.3 ms, 8% more; whole requests 2,448 / 85.8 / 2,450 ms, against 1,909 / 73.8 / 1,912 ms
  before part 1 on another run, where the delete, which this task does not compare, is slower by as
  much. So compare within one run. Since D10 an undo in static mode is the roll back.
- Not run yet (no tests on the laptop): `editing/came_and_went_tests.rs`, the changed helper in
  `own_undo_tests.rs` (every undo there now also reads the document back), and the rest of the
  suite on this change. `UndoResult.ts` and `NotRestoredRelationship.ts` were written by hand: the
  CI step "Protocol types match their Rust source (CR-03.13)" says whether they are right.
- Checked by the adviser on part 3 (2026-12-27): read from its commits; the tests of parts 1 and 2 passed in CI (1,215), those of part 3 had not run yet.
- Left: parts 4 and 5.
- For part 4: a whole document (`DiagramValue::Whole`) still goes back without comparing. `mode`
  `whole` fails at the first thing that stays. Redo still replays the operations, so it can fail
  after an undo that left an added object. A `conflict` names the first added object that stays.
- For part 5: the names in `not_restored` are null for most relationships, and the editor no longer
  has the relationship, so its notice may need the two tables' names too. The line "roll back" of
  `undo_speed` is what an undo does while nobody else edits (D10); "recorder undo" is the one with
  others, which now also copies the changes and looks through the document at the end.
- For `live-editor`: `changes.revert` itself does not answer `not_restored`; only `undo` does. A
  `document.replace` of somebody else does not bring its DBML text along.
- Decisions: D1 to D13.
- Files: `crates/dbtablesketch-core/src/editing/` (`revert.rs`, `revert_fit.rs`,
  `change_checks.rs`, `came_and_went_tests.rs`, `own_undo_tests.rs`, `change_recorder.rs`,
  `history.rs`, `apply.rs`), `src/operations/revert_operations.rs`, `src/protocol/request_types.rs`,
  `examples/undo_speed.rs`, `packages/core-protocol/src/generated/`, `performance-budgets.json`,
  `docs/plans/09-core-interface.md`.
- Open questions: none.
