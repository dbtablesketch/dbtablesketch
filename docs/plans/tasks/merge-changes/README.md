# merge-changes Merge changes made elsewhere (#417)

Task B9 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, static mode and `/draw`. After it Save on a linked file that somebody else changed puts both sides together, and asks only about what contradicts itself. The same holds for two tabs with one diagram of the browser.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue merge-changes part N from docs/plans/tasks/merge-changes/README.md.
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
| Worktree | `worktrees/merge-changes` | 2027-01-01 |
| Branch | `feat/merge-changes` from `origin/develop` at `da571397`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#417] summary` | 2027-01-01 |
| Pull request | #1528 (draft; part 8 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #417 (PG-19); part sub-issues #1520 to #1527 (label `part`) | 2027-01-01 |
| Criteria | PG-19.1 to PG-19.9, and PG-09.7 reworded (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/merge-changes`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#417] merge develop into feat/merge-changes"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/merge-changes/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The branch holds `feat/diagram-lock` (#1519) from its beginning, and with it everything that merges before that one. It merges after it. Never change what those branches brought because of a failure of theirs: name it in Handoff, the adviser passes it on. The adviser merges `feat/diagram-lock` in again when a part needs more of it.
- Parts 1 to 4 run beside `diagram-lock`: they leave alone what it changes, the lock's marks in the top bar, the refusals in the core and the save path. Parts 5 to 8 wait until its parts 3 to 5 are done, since both change how a diagram is saved.
- The owner allows lint and light tests on the laptop again for now (2027-01-01, until they say stop): eslint, svelte-check and the unit tests of the files a part changes, one at a time. Playwright, whole builds, whole suites and heavy cargo runs stay in CI. This goes before the rule above that forbids every check.
- A lint rule wants every name in the browser's storage through `storageName(...)` of `#lib/storage/storage-names.ts`.
- `offline-app` builds on it.
- Nobody's change is ever lost in silence: what is not in the result was a listed conflict, and until the click on Merge no document, file or browser storage changes.
- The three documents have the same names everywhere: `base` (what this tab last read from or wrote to that place), `mine` (the open one) and `other` (what is there now). A person reads Mine and Theirs.
- Live editing and the server stay as they are: SV-06.10's and RT-04.6's choices are not touched.
- The names of files and functions below are those of 2026-12-30, before `proposals-panel`, `canvas-threads` and `diagram-lock`: look for them again before using them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1520 | The dialog with its conflicts, the message and the save status in `/d/online-shop` (the look of PG-19.2, PG-19.3, PG-19.7, PG-19.8) |
| 2 | `part-02-what-both-sides-changed.md` | opus | #1521 | `merge.review` in the core, with every conflict of a field and of a delete (the core's half of PG-19.2 and PG-19.3) |
| 3 | `part-03-one-merge-one-step.md` | opus | #1522 | `merge.apply` with the choices, broken rules as conflicts, and one undo step (PG-19.3's rules and PG-19.5 in the core) |
| 4 | `part-04-a-thousand-pairs-and-the-code.md` | opus | #1523 | PG-19.4's random test and the text of code mode (PG-19.9's Rust half) |
| 5 | `part-05-what-was-last-read.md` | opus | #1524 | The base of a linked file and of the browser's copy, kept over a reload (PG-19.1) |
| 6 | `part-06-save-merges.md` | opus | #1525 | Save on a changed file merges, asks or offers the old choice (PG-19.2, PG-19.3, PG-19.5, PG-19.8, and PG-09.7 reworded) |
| 7 | `part-07-tabs-autosave-and-the-lock.md` | opus | #1526 | The browser's own copy, autosave's status, a file that changes again, and locking a changed file (PG-19.6, PG-19.7, the rest of PG-19.8) |
| 8 | `part-08-large-keyboard-and-ready.md` | opus | #1527 | PG-19.9's speed, accessibility, the whole way, the texts and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 In the design preview (2027-01-01; Playwright and the build run in CI only, still open)
- [x] Part 2 What both sides changed (2027-01-01; CI on the last commit still open, the js job red until #1482 merges)
- [ ] Part 3 One merge, one step
- [ ] Part 4 A thousand pairs, and the code
- [ ] Part 5 What was last read
- [ ] Part 6 Save merges
- [ ] Part 7 Tabs, autosave and the lock
- [ ] Part 8 Large diagrams, keyboard, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/merge-changes`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the core gets two requests, `merge.review` and `merge.apply`, as `docs/plans/09-core-interface.md`, Planned requests, has them. The app compares nothing by itself. Reason: one set of rules, tested in Rust.
- D3 (2027-01-01, adviser): a merge is the changes from `base` to `other`, made on `mine` field by field where `mine` still has the value of `base`. That is what a revert does with the changes from `other` to `base` (`editing/revert.rs`), so part 2 looks first whether its rules carry the merge, before anything new is written.
- D4 (2027-01-01, adviser): a conflict is a group of changes that stand and fall together, with one choice: a table deleted here and changed there is one conflict, with the columns and lines added to it named inside. Reason: a choice then never brings up another question, and PG-19.3's list stays short.
- D5 (2027-01-01, adviser): places, sizes, colors, the order of lists and `meta` never ask: `mine` stays where both changed.
- D6 (2027-01-01, adviser): once a merge is applied, `other` is the new base of that place, with its stamp, before anything is written. Reason: when the write fails or the file changes once more, the next try starts from what the document really holds.
- D7 (2027-01-01, adviser): the number in "Merged 3 changes" is what compare's View counts from my document before the merge to the merged one, so the message and View never disagree. A merge of places and colors alone says so in words, without a number.
- D8 (2027-01-01, adviser): the kept bytes of a linked file are in a store of their own, written in one transaction with the link's stamp. Without room for them the save goes on, there is no base, and the old question stands. The base of the browser's own copy is with the tab and in its recovery draft.
- D9 (2027-01-01, part 1): the merge dialog itself has Overwrite and Open the file's version, under "Or keep one version whole:", so its props also have `onOverwrite` and `onOpenFileVersion`. Reason: PG-19.8 says the dialog keeps the old choice; the part's list of props had left it out.
- D10 (2027-01-01, part 1): no `design-parity-merge.spec.ts` yet. A pixel comparison needs the real editor beside the preview, and the editor uses the dialog from part 6 on, so part 6 writes it (the dialog and the old choice with a reason, light and dark). Reason: until then there is nothing to compare with.
- D11 (2027-01-01, part 1): where the file can be merged, autosave shows only the save status, not PG-17.4's notice, whose words ask which version to keep. Part 7 decides for the real editor, which may not know yet whether the file can be merged.
- D12 (2027-01-01, part 2): the merge compares the three documents as JSON, object by object and field by field (`merging/merge_documents.rs`), not with the changes of a revert (D3 asked to look). The rule is the same, `other` where `mine` still has the value of `base`, but `editing/revert.rs` only counts what it leaves, treats a value both sides set alike as something that stays, finds an object that moved by its position and mends what does not fit without a word. It is unchanged. The answer is a whole merged document, which part 3 can record as one step list by list (`ListChange`, `code_mode/document_change.rs`).
- D13 (2027-01-01, part 2): the fixtures are one `base.dbts.json` and one file for each case with the steps of each side and the answer, in place of three whole files in a folder each. Reason: a reader sees what a case is about, in a third of the size. That every field of the format is merged, from one side and from both, is a test that walks the JSON Schema (`merging/every_field_tests.rs`).
- D14 (2027-01-01, part 2): a delete goes before a new color, size or place of the same object, on either side, without a question. Reason: D5 says looks never ask, and the result is then the same whichever side is mine (PG-19.4).
- D15 (2027-01-01, part 2): a relationship that one side added to a table the other deleted, or changed there, is in that table's conflict, also when nothing else in the table changed. Reason: D4.
- D16 (2027-01-01, part 2): `merge_refused` is an error code of its own, with the reason in its details. `x` and `y` of a place are taken together, and so are a line's bend and route: half of a move would put a table where nobody did.
- D17 (2027-01-01, part 2): the budget of `core.wasm` is 501,000 bytes (491,000 before), for 499,103 measured with the merge and the lock; without the merge the lock left it at 490,673. Two kinds of set that only the merge used were taken out first, which saved about 1,750 bytes. `live-core.wasm` stays in its 600,000 (581,069). No cargo feature keeps the merge out of either, since both need it. Reason: the owner's rule of 2026-12-24.

## Handoff

- Done: part 2. The core answers `merge.review` (`docs/plans/09-core-interface.md`, Tools, has the whole answer): `crates/dbtablesketch-core/src/merging/`, with 44 cases in `packages/core-protocol/fixtures/merge/`. Nothing in the app calls it yet, so there is no line in the changelog.
- Checked: on `98720250` every Rust test but one of the lock's (2,863 of 2,864), clippy, the generated types and the builds passed in CI. The merge code was made smaller after that: it compiles, and with the modules of `5a82a322` the worker tests pass on the laptop, but its Rust tests have not run again. Part 3 reads them first.
- CI: the js job stays red on the app's total JavaScript, 1,166,716 bytes of 1,160,000 on `8ccd00aa`, until #1482 merges, which raises that budget to 1,170,000; do not raise it here. The other failures up to `98720250` came with `settings.locked` (making a copy, the count of older files, axe on `?show=locked`). `feat/diagram-lock` at `b5f8ea28`, its parts 2 to 5, is merged in since and mends them. CI on the last commit is still open.
- The merges of develop and of `feat/diagram-lock` on 2027-01-01 had conflicts only where both sides added a line (error codes, conformance checks, the landing page's comparison), which are both kept, and in the count of `acceptance/README.md`, which the script gave. A locked diagram still answers `merge.review`, as it does `patch.review`; `merge.apply` in part 3 has to refuse it with `locked` (`require_unlocked`).
- Sizes (gzip): `core.wasm` 489,137 bytes before part 2 and 499,103 on `5a82a322`, 1,536 of that from the lock, with a budget of 501,000 now (D17), so about 1,900 are left for parts 3 and 4. `live-core.wasm` 570,624 and 581,069 of 600,000. Both need the merge, since `/draw` on a server runs `live-core.wasm`.
- Checked by the adviser on the commits, the plan and the sizes of `core.wasm`; the Rust tests had not run on the smaller merge code yet.
- Left: parts 3 to 8.
- For part 3: `merge_documents` gives the merged document with `mine` for every conflict, and its conflicts. Theirs is not built: a choice goes into `Merger::merge_field`, `ask_about_delete` and the cells of `merge_records`. Still to come as rules: a line, an index, sample data or a membership of a deleted column, enum, group or schema, a second primary key, and a line between two tables that the same side deleted, which is in the conflicts of both tables, so these two need one choice. The merged document may hold such a misfit until then.
- For part 6: `merge-dialog.svelte` and `merge-messages.ts` are loaded on demand; the reasons, the message and the label of the undo step are in `messages.fileChanged`, since the editor may need them first. `showMergedNotice` and `dismissMergedNotice` are in `file-changed-notice.ts`; the preview dismisses the message at the next step, so that Undo never takes back something else. It also writes the parity test (D10). In the preview View opens the pretend pair of compare mode, not the merge.
- For part 7: `SaveStatus` has `changed_elsewhere`, and `saveStatusTip` of the top bar is its tooltip and makes it stand out (D11). Below 1024 px the top bar shows no save status, as before; Save does the same there.
- For part 6, more: a conflict's values are as the file writes them, so a `group_id`, `schema_id`, an enum's id or a line's ends are ids, and a line, an index or a check may have no name. The app finds the names in the three documents, as compare does (`compare-marks.ts`).
- Decisions: D1 to D17.
- Files: `crates/dbtablesketch-core/src/merging/` (new), `src/protocol/` (`errors.rs`, `envelope.rs`, `request_types.rs`), `src/tools/`; `tests/merge_review.rs` (new), `tests/request_payloads.rs`; `packages/core-protocol/`: `src/requests.ts`, `src/envelope.ts`, `src/generated/Merge*.ts` (new), `conformance/checks/merge-checks.ts` (new), `fixtures/merge/` (new); `apps/web/src/lib/core/core-worker.test.ts`.
- Open questions: none.
