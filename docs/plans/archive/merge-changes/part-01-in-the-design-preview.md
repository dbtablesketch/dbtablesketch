# Part 1: In the design preview

## Goal

The owner can see what a merge asks and says before the core can merge.

## Read first

1. This plan's README.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, Merging.
4. PG-09.7 and PG-17.4 in the same acceptance file.
5. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/diagrams/file-changed-dialog.svelte` is the old choice, shared by the preview and the editor; `file-changed-notice.ts` is the notice of autosave and of opening. The words are `fileChanged` in `apps/web/src/lib/i18n/en.ts`.
- The preview pretends to save in `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts`; `saving-dialogs-preview.spec.ts` tests PG-09.7 there.
- How a change is said in words: `apps/web/src/lib/features/version-history/compare/change-words.ts`, and a long list draws only the rows in view with `windowed-rows.svelte.ts` beside it. Look what the review of changes (`features/change-review/`) shares of it.
- The people of tests and pictures are Shibbir, Raihan, Rezaul, Minhaz and Shakib, but a file says nobody's name: the dialog has none.

## Code

Files: `apps/web/src/lib/features/diagrams/merge-dialog.svelte`, `merge-conflict-row.svelte`, `merge-view.ts` (new: the props' types), `file-changed-dialog.svelte`, `file-changed-notice.ts`, `apps/web/src/lib/features/shell/editor-top-bar.svelte`, `apps/web/src/lib/features/design-preview/preview-saving.svelte.ts`, `preview-editor.svelte`, `apps/web/src/lib/i18n/merge-messages.ts` (new), `apps/web/tests/e2e/merge-dialog-preview.spec.ts`, `design-parity-merge.spec.ts` (new).

1. **`MergeDialog`** by props alone: `{ isOpen, fileName, mergedCount, conflicts, choices, onChoose, onChooseAll, onMerge, onCancel }`. Each conflict: the object's name with its table, the field, Before, Mine and Theirs, and a radio group Mine or Theirs, Mine chosen. Above the list Mine for all and Theirs for all. What else is merged stands in one sentence.
2. **A conflict of a delete** says it in words: "You deleted the table orders. The file has 2 new columns in it." with Keep it deleted and Take theirs.
3. **The reasons of the old choice**, shown in `file-changed-dialog.svelte` when it is not because of a missing base: another diagram, a newer app, a file that cannot be read, a locked one (Save as a copy in place of Overwrite).
4. **The message** "Merged 3 changes from orders.dbts.json." with View and Undo, and **the status** "The file changed elsewhere.", a button.
5. **`?show=merge`**, `?show=merge-many` (60 conflicts), `?show=merge-refused` and `?show=file-changed-status` open them.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The preview shows the four states, by keyboard too, and choosing for all changes each row (Playwright).
- At 360 px and in both themes nothing is cut off; long names and values wrap.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The editor itself does not use the new dialog yet.
- Tick this part in README Status and rewrite README Handoff.
