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
- [x] Part 3 One merge, one step (2027-01-01; CI on the last commit still open)
- [x] Part 4 A thousand pairs, and the code (2027-01-01; CI on the last commit still open, the size of `core.wasm` not known yet)
- [x] Part 5 What was last read (2027-01-01; CI on the last commit still open)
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
- D18 (2027-01-01, part 3): everything that `mine` and `other` do not have alike is a piece, a field or a whole object, taken from one side (`merging/pieces.rs`). Pieces that fit only together get one group and one choice, and the choice takes that side's version of all of them (`broken_rules.rs`). Reason: each side's own diagram fits together, so a choice never leads to a second question, whatever else is chosen. This is the one choice for a line between two deleted tables too.
- D19 (2027-01-01, part 3): what went only because its object did is in that object's conflict and comes back with it: the relationships of a table, the indexes of a column, the columns with an enum's type, the tables of a group. So `merged` of four cases of part 2 is 0 now, not 1. Reason: with Mine a kept group would otherwise be empty, without a word.
- D20 (2027-01-01, part 3): a conflict also has `rule`, the code of the broken rule or null, and each change in `also` has `by`, the side that made it. Reason: a broken rule has changes of both sides, and the app has to say which is whose.
- D21 (2027-01-01, part 3): two objects with one name, two identity columns and cascading foreign keys that meet are no conflict: both stay and Issues lists them, as RT-01.6 has it for names. Reason: the core refuses none of them when a person makes them.
- D22 (2027-01-01, part 3): `merge.apply` puts the merged document in the place of the open one as a whole, as Restore version does, not list by list (D12 had that open). `changed` still names only what differs. Reason: the undo gives back the very bytes, and it takes the least code.
- D23 (2027-01-01, part 3): `merge.apply` refuses a diagram that is edited live with `unsupported`. Reason: live editing stays as it is (Rules).
- D24 (2027-01-01, part 4): `merge.review` and `merge.apply` refuse with a fifth reason of `merge_refused`, `code_has_errors`, when my text stays and cannot follow: it has errors and relationships would move in it (CM-13.4), or it was never readable since the file was opened and the merge changes the schema, the name or the description. Reason: once such a text is mended it wins over the diagram (`CannotWrite` in `code_requests.rs`), so it would delete all that was merged without a word. A text whose errors were typed in this session follows, and is merged.
- D25 (2027-01-01, part 4): both requests wait until the text of code mode was read, as `serialize` does, and also read one that nobody looked at yet. Both refuse a diagram that is edited live (D23 had it for the apply alone). Reason: what was typed belongs to my document, and only a reading knows of the errors. Without a reader the merge goes on, as a save does.
- D26 (2027-01-01, adviser): a merge that would take the other side's text is refused with `code_has_errors` too, when that text has errors and my side changed the schema, the name or the description. Reason: once the text is mended it wins over the diagram, so what I drew would be deleted without a word, and a merge promises that neither side's changes are lost (PG-19.4, PG-19.6). D24 has the same for my text. PG-19.8 names the reason now.
- D27 (2027-01-01, part 5): what a linked file had is kept with the stamp it had then, and counts only for a link with the same stamp. Reason: another tab can save the file and move the kept bytes on; with those as the base, that tab's changes would be gone without a word. The open tab also holds its own bytes, so it still has its base then.
- D28 (2027-01-01, part 5): without room in the browser's storage a recovery draft is written again without its base. Reason: the changes matter more than a later merge.
- D29 (2027-01-01, part 5): a file opened over a saved copy of the same diagram has the file's bytes as the base of the browser's copy, with the time that copy was saved. Reason: opening the file takes the place of that copy, as before, and only what another tab saves afterwards is newer.
- D30 (2027-01-01, part 5): the budget of `core.wasm` is 506,500 bytes (501,000 before). CI measured 504,747 on `238b516d`, with parts 3 and 4; the other 1,753 are for D26, which is not measured yet, and about 500 of room for #1530. No easy saving was found: the merge already shares the readers and writers of the file format. Reason: the owner's rule of 2026-12-24.

## Handoff

- Done: part 5 (PG-19.1). D26 in the core, in a commit of its own, and what was last read in the app. Nobody sees a change yet, so there is no line in the changelog.
- D26: a merge that takes the other text is refused with `code_has_errors` when that text has errors and my side changed the schema, the name or the description. The core reads it as `dbml.format` would (`code_session/other_text.rs`), only in that case, and both requests wait for it. When no reader answers in time the merge goes on, as in D25.
- For part 6, the bases: `controller.baseOfLinkedFile` has the bytes of the file at `link.stamp`, or null (no link, a link from before, no room, or another tab that met the file before this one opened); with null the old question stands. `controller.baseOfBrowserCopy` is `{ savedAt, bytes }` or null, always null on a server; `savedAt` is null while nothing was saved. Both are the very buffers that other fields hold, so give a request a copy. After a merge `#keepMetFile(link, stamp, bytes)` sets the file's stamp and base together (D6); it keeps them in storage too.
- For part 7: a draft has `base`, and restoring it, also after a crash, brings that one back, so `baseOfBrowserCopy.savedAt` differs from the stored one when another tab saved. A save still writes over what another tab saved, as before: nothing compares them yet.
- Known and left: `writeLinkedFile` takes the stamp after its write, so a program that writes in the moment between has its change counted as ours. For part 7 (PG-19.7).
- CI on the last commit of this part is still open.
- Checked on the laptop: `merge_code` (13 tests), clippy with no default features and with `live`, the unit tests of `storage` and of the files changed in `features/diagrams` (285), eslint on the changed files, and svelte-check. Not run: the other Rust tests, the WASM builds, `tests/e2e/merge-base.spec.ts`.
- CI on `238b516d` (part 4): `rust (ubuntu-latest)`, `rust tests (SQLite)`, `server tests (PostgreSQL 15)` and `performance` passed; the e2e jobs had not ended. `js` failed for the size of `core.wasm` alone, 504,747 bytes of 501,000; the budget is raised (D30). `live-core.wasm` had 586,266 of 600,000, all four modules 1,262,617 of 1,290,000.
- Part 6 begins with the `js` job of this part's last commit: it measures `core.wasm` with D26. Lower `coreGzipBytes` when more than about 500 bytes are left, and write the number in its `$comment`. The app's JavaScript had 1,168,509 of 1,170,000 before this part, so it is close too, and part 6 needs more.
- For part 6, the bytes: a request moves its `ArrayBuffer`s to the worker, so keep the bytes and give `merge.review` and `merge.apply` a copy each.
- For part 6, a fifth reason (D24): `MergeRefusal` in `merge-view.ts`, `refusals` in `messages.fileChanged` and the preview's list of reasons need `code_has_errors`, with a sentence that says to fix the errors in the code first; Overwrite stays there. PG-19.8 names the cases of the old choice and does not have this one yet (for the adviser). A conflict about `settings.code_relationships` can be refused at the apply alone, when Theirs is chosen.
- For part 6: a conflict has a main object and `also`. With `deleted_by` it is the dialog's `DeleteConflict`; with `field` a `FieldConflict`, which has something in `also` when `rule` is `relationship_column_count`; with neither it is a `RuleConflict` about a table with two primary keys, and each side's words come from the changes in `also` with its `by`. Theirs can take away a new column or table of mine (with the type of an enum that they deleted), which is in `also` as `added` by `mine`, so the dialog has to name it.
- For part 6, more: `merge-dialog.svelte` and `merge-messages.ts` are loaded on demand; the reasons, the message and the label of the undo step are in `messages.fileChanged`, since the editor may need them first. `showMergedNotice` and `dismissMergedNotice` are in `file-changed-notice.ts`; the preview dismisses the message at the next step, so that Undo never takes back something else. It also writes the parity test (D10). In the preview View opens the pretend pair of compare mode, not the merge. A conflict's values are as the file writes them, so a `group_id`, `schema_id`, an enum's id or a line's ends are ids, and a line, an index or a check may have no name. The app finds the names in the three documents, as compare does (`compare-marks.ts`).
- For part 7: `SaveStatus` has `changed_elsewhere`, and `saveStatusTip` of the top bar is its tooltip and makes it stand out (D11). Below 1024 px the top bar shows no save status, as before; Save does the same there.
- Checked by the adviser on the commits, the plan, the reading of the other text and the checks of `238b516d`; CI on `7616dea7` had not begun.
- Left: parts 6 to 8.
- Decisions: D1 to D30.
- Files: `crates/dbtablesketch-core/src/code_mode/code_session/other_text.rs` (new), `src/merging/merged_text.rs`, `tests/merge_code.rs`; `apps/web/src/lib/storage/` (`browser-database.ts` at version 4, `file-links.ts`, `recovery-drafts.ts`, `put-recovery-draft.ts` new, `draft-worker.ts`, `browser-storage.ts`), `features/diagrams/diagram-storage-controller.svelte.ts`, `create-new-diagram.ts`, `tests/e2e/merge-base.spec.ts` (new); `docs/plans/06-data-model.md`, `09-core-interface.md`.
- Open questions: none.
