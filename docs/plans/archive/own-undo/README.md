# own-undo Undo of one's own steps (#1054)

Today an undo step is a list of functions that hold list positions and work only newest first. This task makes each step data (the id, the field, the value before and after), so that a step can be taken back after another person's change came in between. There is no live connection yet: tests play the other person. It covers RT-05 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue own-undo part N from docs/plans/archive/own-undo/README.md.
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
- [x] Part 5 Speed, size and texts (2026-12-27)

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
- D20 (2026-12-27, part 5): "no more than 10% slower" (RT-05.7) is read as the whole `undo` request,
  which is what a person waits for: 4 to 7% slower than `76ffc83c`. The step inside it that puts the
  objects back is 20 to 32% slower alone (3 to 5 ms), since it now copies each object for redo; with
  that copy a redo takes 31 to 36 ms where it took about 1,570. The new limit `undoDelete` is 400 ms:
  256 ms measured, by the rule of `dbmlSync`.

## Handoff

- Done: part 5, and with it the plan.
  - Notices (RT-05.2 to RT-05.5): `describeRefusedStep` and `describeNotRestored` in
    `apps/web/src/lib/features/diagrams/refused-step.ts`, texts in `undoFeedback` of `en.ts`, shown by
    the undo and redo commands (`create-diagram-commands.ts`) in the place of the undo message. The
    core adds `details.whole` (D18, `09-core-interface.md`).
  - Speed test: `apps/web/tests/performance/undo-speed.spec.ts`; the requests to the core worker that
    it shares with `dbml-sync-speed.spec.ts` are in `core-requests.ts`.
- Part 4 in CI (`fcb85e7e`): all 1,258 Rust tests passed, the random steps among them, and the type
  files written by hand match. Nothing had to be fixed.
- Speed against `76ffc83c`, native, in one CI job (160888728238), medians of 5 runs in three rounds
  taken in turns. The step that built the old code is out of `ci.yml` again.

  | Deleting 2,000 tables | Before | Now |
  |---|---|---|
  | `undo` request | 68.4, 71.5, 70.5 ms | 71.5, 74.6, 75.1 ms |
  | putting the objects back alone | 16.3, 16.4, 16.5 ms | 19.7, 19.8, 21.8 ms |
  | `redo` request | 1,579, 1,568, 1,580 ms | 31, 35, 36 ms |
  | `apply` request, median | 1,580, 1,575, 1,585 ms | 1,784, 1,787, 1,781 ms |
  | `apply` request, fastest | 1,575, 1,570, 1,583 ms | 1,639, 1,635, 1,638 ms |

  The delete itself (`apply`) is about 13% slower in the median and 4% in the fastest run. No
  criterion limits it; the recorder alone takes the same time as before, and the cause is not known.
- In the built app (job 160890010241): undo 191 to 256 ms, redo 36 to 47 ms.
- Typing in code mode at 2,000 tables, `develop` (`c710327f`) beside this branch, two different runs:
  an edit at most 68 and 72 ms, the whole text read at most 163 and 161 ms, no task over 50 ms in both.
- Size: `core.wasm` is 470,658 bytes gzip of 472,000. The app's JavaScript is in the `js` job's log.
- For `live-editor`: give `createDiagramCommands` a `nameOfUser`, and the refused restore the name of
  the version tagged before it (`versionBeforeRestore`, D19). `not_restored` gives a name only for a
  relationship that had one, so the notice counts the others; naming their tables needs more from the
  core. `changes.revert` itself does not answer `not_restored`, and a Restore cannot be sent as one
  (`write_changes` gives none for a whole document). The operation's text of an import is no longer
  read by a redo, so no test compares it with the typed paste; whoever sends it to others needs one. A
  `document.replace` of somebody else does not bring its DBML text along.
- Left: the adviser's check, the merge and the fold. RT-05.1 and RT-05.5 stay unticked until
  `live-editor`.
- Decisions: D1 to D13 and D18 to D20. Part 4 named D14 to D17 in its Handoff but never wrote them
  into the list. Its notes say what two were about: D14, a turn with no batch of others since takes
  the changes back and compares nothing; D15, typed code goes through `change_list`. What D16 and D17
  were is not known, so the numbers stay free.
- Files: `crates/dbtablesketch-core/src/editing/` (`apply.rs`, `whole_steps_tests.rs`),
  `apps/web/src/lib/features/diagrams/` (`refused-step.ts`, `create-diagram-commands.ts`, their
  tests), `apps/web/src/lib/features/canvas-ui/undo-message.ts`, `apps/web/tests/performance/`,
  `performance-budgets.json`, `docs/plans/09-core-interface.md`.
- Open questions: none.
