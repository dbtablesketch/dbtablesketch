# Part 7: Tabs, autosave and the lock

## Goal

Two tabs of one diagram lose nothing, and nothing merges behind a person's back.

## Read first

1. This plan's README and part 6's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. PG-08.6 and PG-17.4 in the same file.
4. Part 6's Handoff.
5. The files the Code section names.

## Known facts

- `editHere` in `apps/web/src/lib/features/shell/diagram-editor.svelte` takes the lock and opens the stored diagram again, so what this tab had not saved is gone today, and the draft of the other tab may have taken the place of its own. From now on a tab with unsaved changes keeps its document and merges at its next Save; without any it loads the stored one as before.
- Whether the other tab saved: compare the stored summary's `savedAt` with the one this tab knows, before writing, in every save of static mode. A browser without Web Locks has two editing tabs at any time, which this helps too.
- Autosave never merges, so an autosave in the tab that took editing back must stop before it writes over the other tab's version, and say so in the status.
- Both places can have changed at once. The browser's copy is merged first, then the file; when both hold the same, the second finds nothing to do and says nothing.
- The status is a button already (PG-11.3). "The file changed elsewhere." stays until a click on it or Save, also over further edits and a reload with permission (`tellWhenFileChanged` finds it again); without permission nothing is known and nothing is said. The notice of `file-changed-notice.ts` offered to decide: it now offers to merge.
- File > Lock diagram: merge, then lock the result, then write. With Cancel nothing is locked.
- The lock (#1519) is in develop, and develop is merged in and pushed: `fbe1d0e1`. Begin with the check runs of that commit. `8cf234a4` got none, since the branch conflicted with develop. The handover commit is only local, so that this run goes on; your first push cancels it, so read first what has failed there and push once, at the end.
- `merge-conflicts.spec.ts:113` (PG-19.3) and `design-parity-merge.spec.ts` in the dark theme failed twice each on `83281051`: see that both pass now.
- `offline-app` (#1542) runs beside this task and leaves alone `features/diagrams/`, `features/shell/`, `state/` and `storage/browser-database.ts`. Its part 3 waits for the merge of this branch.

## Code

Files: `apps/web/src/lib/features/diagrams/browser-copy-merge.ts` (new), `file-merge.svelte.ts`, `diagram-storage-controller.svelte.ts`, `save-places.ts`, `file-changed-notice.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, the lock's command, `apps/web/tests/e2e/merge-two-tabs.spec.ts`, `merge-autosave.spec.ts`, `merge-and-lock.spec.ts` (new).

1. **Edit here** with and without unsaved changes, and the merge at the next Save, with "the other tab" where a file's name would be.
2. **Autosave** leaves both places alone when they changed; the status says which.
3. **A file that changes between the review and the write**: a Vitest test with a file that changes in between, once and twice, and one that changes while the dialog is open.
4. **Lock diagram** on a changed file.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-19.6 has a Playwright test with two pages that names it, PG-19.7 has Vitest and Playwright tests, and PG-19.8's lock has one.
- A tab that lost editing and was reloaded offers what its draft has, as before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path is left on which a tab writes the browser's copy without having looked at it (`git grep -n "#storage.save"`).
- Tick this part in README Status and rewrite README Handoff.
