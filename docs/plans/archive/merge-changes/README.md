# merge-changes Merge changes made elsewhere (#417)

Task B9 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, static mode and `/draw`. After it Save on a linked file that somebody else changed puts both sides together, and asks only about what contradicts itself. The same holds for two tabs with one diagram of the browser.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue merge-changes part N from docs/plans/archive/merge-changes/README.md.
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
- The owner allows lint and light tests on the laptop again for now (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, one at a time. Not svelte-check, which takes about 1.9 GB of memory (adviser, 2027-01-01): the `js` job runs it on every push. Only one check at a time runs on the laptop, over all worktrees (adviser, 2027-01-01): start each one (eslint, vitest, `bun test`, a small `cargo test`) as `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`, with a long timeout or in the background, since it waits for its turn. Playwright, whole builds, whole suites and heavy cargo runs stay in CI. This goes before the rule above that forbids every check.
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
- [x] Part 6 Save merges (2027-01-01; CI on the last commit still open)
- [x] Part 7 Tabs, autosave and the lock (2027-01-01; CI on the last commit still open)
- [x] Part 8 Large diagrams, keyboard, and ready (2027-01-01; written and pushed, CI on the last commit still open, `gh pr ready` only once every check has passed)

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
- D31 (2027-01-01, part 6): in the browser's storage `other` is the base of a linked file only once the merged diagram is stored there; in the open tab it is so right after the merge (D6). Reason: a page that closes in between would open the diagram from before with the file's new stamp, and its next Save would write over the file's changes without a word.
- D32 (2027-01-01, part 6): a save that asks waits for the answer, and a second Save is the same one. Reason: tagging a version, restoring one and Save before leaving then go on after the merge by themselves, and stop with Cancel. The old choice ends the save, as before.
- D33 (2027-01-01, part 6): with a choice of Theirs, or a file that was merged twice, the number of the message is what `merge.review` counts from the merged diagram back to the one from before. Reason: it is compare's number (D7), counted in the worker. Where it is 0, the message names what compare does not count and has no View.
- D34 (2027-01-01, part 6): `code_has_errors` also has `details.side`, and the app has a sentence for each side. Reason: a person has to know which code to mend.
- D35 (2027-01-01, part 6): a file with the very bytes of the base only gets its new stamp, without a merge, a message or an undo step. Reason: programs that sync or touch files change the time alone.
- D36 (2027-01-01, part 6): the preview's fifth conflict is two primary keys, no longer two tables with one name. Reason: D21, the second is no conflict, and the parity test compares real conflicts. The look is the same.
- D37 (2027-01-01, part 6): the budget of the app's JavaScript is 1,190,000 bytes (1,170,000 before), for 1,179,087 measured on `83281051` and what parts 7 and 8 add. All of the merge, its dialog and its words load on demand; the first load has 184,026 of its unchanged 190,000. Reason: the owner's rule of 2026-12-24.
- D38 (2027-01-01, part 7): every save in the browser looks at the browser's copy right before it writes it, and every write of a linked file looks at the file's stamp once more. A place that changed in between is merged again (PG-19.7); an autosave leaves it. Writes of one tab run one after the other now, so a tab never takes its own earlier save for another tab's. Reason: looking only at the start left the time of the merge and of the first write open.
- D39 (2027-01-01, part 7): once the other tab's copy is merged, the base of the linked file is what that tab last met in it (the kept link and its bytes), when that is later than what this tab did. A file with the very bytes of the browser's copy counts as merged too. Reason: the copy has those changes already, and a person would be asked twice about the same.
- D40 (2027-01-01, part 7): an autosave that finds the browser's copy changed writes nothing at all, also not the file. Where only the file changed it writes the browser, as PG-17.4 has it. Reason: the other tab's version must not be written over, and the recovery draft has the changes.
- D41 (2027-01-01, part 7, the open question of D11): after an autosave only the save status tells of a changed file that can be merged, as in the design preview; the notice with Decide is left for one that cannot (no base, or locked here). The notice after opening a diagram has Merge, or Open the file's version where this browser has nothing that the file lacks. Reason: the preview is the reference. The status is hidden below 1024 px, so there nobody is told before Save.
- D42 (2027-01-01, part 7): another tab's changes have a status of their own, "Another tab changed this diagram.", and sentences of their own in both dialogs. One save that merges both places makes one undo step for each and one message that names both; its Undo takes both back.
- D43 (2027-01-01, part 7): a tab that lost editing drops the autosave that waited. Reason: the tab that took over has read the stored diagram by then, and would have to merge an edit of a second ago. The edit stays in the first tab and its draft.
- D44 (2027-01-01, part 8): code that both sides changed is said in the dialog and, since a merge without a question has no dialog, in the message after it too, also where nothing else came in. Reason: comments would otherwise be gone without a word (PG-19.9). Both are lines of the shared dialog and message that show only then, so the design preview looks as before.
- D45 (2027-01-01, part 8): the three documents of a question, and the two of a comparison, are read each in a task of its own, and without the schema's validator, since the core has read them already; only a file of an older format goes through the reader. Reason: together they were one task of about 75 ms on the laptop (PG-19.9).
- D46 (2027-01-01, part 8, #1556): a rename in the diagram list writes `renamedAt` into the diagram's summary in the browser, and a tab compares it with `savedAt` to see that the stored copy changed. Reason: `savedAt` orders the list, which stays as it was. The file format has nothing of it, and a summary without it reads as before.
- D47 (2027-01-01, adviser): the budget of `dbml.wasm` is 427,000 bytes (406,600 before), its size on CI plus 5% as the rule in `performance-budgets.json` says. Reason: 406,639 measured on `61988d83` (feat/offline-app, with this branch and #1530 in it), 39 bytes over; #1530 had left 12. `core.wasm` has 505,461 of 506,100 there.
- D48 (2027-01-01, part 8): the merge dialog does without the dialog library's lock on selecting text outside it (`preventOverflowTextSelection={false}`). Reason: the lock sets `user-select` on the page's body at each press and takes it off at the release, and each of the two restyled 4,194 elements, 24 to 30 ms in the trace, so a click was over 50 ms (PG-19.9). What it costs: a selection of text dragged out of the dialog can go on into the page behind it.

## Handoff

- develop was merged in twice on 2027-01-01 (`7857536c`, `63bc167b`), with #1530 and #1562, and `dbml.wasm` got a larger budget (D47).
- Done: part 8, and with it the plan. #1528 stays a draft until every check on its head commit has passed; the part's session waits for them, mends what fails and then runs `gh pr ready`.
- Not proven yet, since only CI runs them: that no main-thread task of a merge in 2,000 tables is over 50 ms (`tests/performance/merge.spec.ts`), and the new specs `merge-keyboard`, `merge-whole-way`, `merge-renamed-in-list` and `agent-tools-switch`. Also svelte-check and the sizes with part 8.
- CI on `a87d065b` (parts 6 and 7 in a browser for the first time): 65 of 66 checks had passed and none had failed when develop (`31776712`) was merged in; `server e2e (3/5)` was still running.
- New in part 8: each document is read in a task of its own (D45), code left out is told of (D44), the changelog, a row in the landing page's comparison, the `merge` budget.
- Asked by the adviser on the way: #1556, a rename in the diagram list is merged by an open tab's next Save (D46, for the adviser to close); MC-08.7's test of the switched off API is two tests now, with nothing checked less.
- Sizes, gzip, on `7857536c`: `core.wasm` 505,461 of 506,100, `live-core.wasm` 586,773 of 600,000, `dbml.wasm` 406,639 of 427,000 (D47), all JavaScript 1,182,102 of 1,190,000, the first load 184,269 of 190,000. Part 8 changes nothing in Rust.
- Which test proves what, for the fold (e2e in `apps/web/tests/e2e/`, unit tests in `features/diagrams/`, Rust in `crates/dbtablesketch-core/`):
  - PG-19.1: `merge-base.spec.ts`, `file-links.test.ts`, `recovery-drafts.test.ts`.
  - PG-19.2: `merge-linked-file.spec.ts`, `merge-whole-way.spec.ts`, `every_field_tests.rs`; on `/draw` `tests/server/merge-linked-file-playground.spec.ts`.
  - PG-19.3: `merge-conflicts.spec.ts`, `merge-keyboard.spec.ts`, `design-parity-merge.spec.ts`, `merge_rules.rs`.
  - PG-19.4: `random_pairs_tests.rs`, `merge_code.rs`.
  - PG-19.5: `merge-linked-file.spec.ts`, `merge-whole-way.spec.ts`, `merge_apply.rs`.
  - PG-19.6: `merge-two-tabs.spec.ts`, `merge-renamed-in-list.spec.ts`.
  - PG-19.7: `merge-autosave.spec.ts`, `merge-two-tabs.spec.ts`, `merge-again-and-autosave.test.ts` (a write in between).
  - PG-19.8: `merge-refused.spec.ts`, `merge-and-lock.spec.ts`, `merge-conflicts.spec.ts`, `merge_code.rs`.
  - PG-19.9: `merge_code.rs`, `merge-keyboard.spec.ts` (what is said of the code), `tests/performance/merge.spec.ts`, and the `js` job for the size.
  - PG-09.7, reworded: `saving-linked-files.spec.ts`, `saving-file-changed-notice.spec.ts`, `merge-linked-file.test.ts`.
- axe in both themes: the preview's four states in `merge-dialog-preview.spec.ts`, the editor's dialog, message and old choices in `merge-keyboard.spec.ts`.
- Known and left: a program that writes the file in the milliseconds between our last look and the end of our write is not seen. The playground's table cap makes one more reading of three documents, in one task, which is not measured.
- PG-09.7 is ticked again in this branch, as the adviser asked (2027-01-01): PG-09 is Accepted, so the acceptance job fails on an open criterion of it. PG-19.1 to PG-19.9 are left for the fold.
- The speed test missed in both of its runs (`7a8fffd5`: 58 to 61 ms and 52 ms; `63bc167b`: 56 ms and 57 to 66 ms), at the clicks on Theirs for all and Merge. Finding the buttons by CSS in place of by role did not mend it; the trace of `63bc167b` named the cause, the dialog's lock on selecting text, which is off now (D48). The limit is still 50 ms, and the next run shows whether it is met.
- Two more failed in the job of `7a8fffd5` and passed on `63bc167b`, so they are not this branch's: AI-09.1 (87 ms, mostly the garbage collector) and RT-09.11 (a ratio of 1.512 for 1.5).
- Left: nothing but the checks and `gh pr ready`.
- Decisions: D1 to D48.
- Files: in `apps/web/src/lib/`: `features/diagrams/` (`file-merge.svelte.ts`, `merge-conflict-words.ts`, `merge-dialog.svelte`, `file-changed-notice.ts`, `browser-copy-merge.ts`, `diagram-storage-controller.svelte.ts`), `storage/browser-storage.ts`, `i18n/`; the specs named above; `performance-budgets.json`, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`.
- Open questions: none.
