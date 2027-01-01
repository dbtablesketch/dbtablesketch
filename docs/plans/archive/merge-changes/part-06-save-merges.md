# Part 6: Save merges

## Goal

A person presses Save and has both sides in the file.

## Read first

1. This plan's README and part 5's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. PG-09.6, PG-09.7 and PG-09.9 in the same file.
4. Part 1's components, part 3's and part 5's Handoff.
5. The files the Code section names.

## Known facts

- `#writeNow` in `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` stops at `fileChangedQuestion` before anything is serialized. The permission was asked on the click by then, and a second question of the browser would need another click: check what Chrome does after a dialog that stays open for a while.
- A core that merges needs the open document: edits on their way settle first (`session.whenEditsSettle`).
- Read the file once, with its stamp (`readLinkedFile`), review, apply, make `other` the base with that stamp (D6 of this plan), look at the stamp again and write. A file that changed meanwhile starts the merge again from the new base; nobody is asked twice about what was answered, since that is in `mine` by then.
- View compares my document from before with the merged one (`compare` as the History panel opens it, without a stored version): keep those bytes until the message goes. Undo is the core's undo, offered only while the merge is the newest step.
- `save-before-tagging.ts` answers `file_changed` with a sentence of its own, Lock diagram of `diagram-lock` saves too, and leaving with Save waits for the answer: each of them goes on after the merge and stops with Cancel. `git grep -n "file_changed"` finds them.
- `device-files.ts` in `apps/web/tests/e2e/` is the pretended device; `putDeviceFile` changes a file while the page is open.
- Tests name PG-09.7 in four spec files, for the case that now merges. The criterion is reworded to what is left of it (no base, another diagram, a newer app, not readable, locked), and unticked until its tests have run.
- PG-19.8 has the case of code with errors since D26, so that point of Handoff is done. The sentence for `code_has_errors` has to be right for both sides: the errors can be in the code here or in the code of the file, and the person has to read which.
- The run on `7616dea7` is the first with parts 4's mended size, D26 and part 5: hold your first push until `js`, the Rust jobs and the `e2e (app ...)` shards on it have ended (`merge-base.spec.ts` runs for the first time), and mend what they show in a commit of its own. Write this part meanwhile. Set `coreGzipBytes` from what `js` measures, with about 500 bytes of room for #1530.
- The app's JavaScript had 1,491 bytes left of 1,170,000 before part 5. Load the dialog, its words and the steps of the merge on demand first; then raise `totalGzipBytes` by what parts 6 to 8 need, by the rule in `$comment`, with the number measured. `firstLoadGzipBytes` stays.
- Ask nothing of a person twice, and lose nothing without a word: for each way out of the dialog (Cancel, Escape, the tab closed, the file changed again, the permission taken away) a test says what the document, the file and the unsaved state are then.
- #1512, #1519 and #1503 are about to merge. Merge develop in with a push you make anyway.

## Code

Files: `apps/web/src/lib/features/diagrams/file-merge.svelte.ts` (new: the steps and the question, so the controller only calls it), `diagram-storage-controller.svelte.ts`, `create-diagram-commands.ts`, `apps/web/src/lib/state/core-session.svelte.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/e2e/merge-linked-file.spec.ts`, `merge-conflicts.spec.ts`, `merge-refused.spec.ts` (new), `saving-linked-files.spec.ts`, `docs/plans/acceptance/02-diagrams-and-storage.md` (PG-09.7).

1. **`FileMerge.start(reason)`** with the outcomes `merged`, `asking`, `refused` and `cancelled`, one at a time; Save pressed twice starts one.
2. **Without a conflict** no dialog: saved, the message, View and Undo.
3. **With conflicts** the dialog; Cancel leaves the document, the file, the browser's copy, the undo history and the unsaved state as they were.
4. **The old choice** with its reason; Save as a copy for a locked file.
5. **Loaded on demand**: the dialog and its words are not in what the editor loads first.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-19.2, PG-19.3, PG-19.5 and PG-19.8 have Playwright tests that name them, on `/draw` too for PG-19.2.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The preview and the editor show the same dialog, message and reasons.
- Tick this part in README Status and rewrite README Handoff.
