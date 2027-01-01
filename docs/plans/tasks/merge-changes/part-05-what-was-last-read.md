# Part 5: What was last read

## Goal

The app knows what a file was when this diagram last met it.

## Read first

1. This plan's README and part 4's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. Part 2's Handoff, for the form of `base`.
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/storage/browser-database.ts` has version 3 with six stores (look again: other tasks may have added one). An upgrade keeps everything, and another tab with the older version closes its connection by `onversionchange`. The app at `/next/app/` has names of its own (`storageName`).
- `apps/web/src/lib/storage/file-links.ts` keeps the link with its stamp: `write`, `updateStamp`, `remove`. The bytes go beside them in one transaction, never into the link itself, since `list` reads every link for the diagram list.
- `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` meets the file in `openFile`, `openFileVersion`, `#writeLinkedFile` and `#linkToFolder`; `dropChangesKeptInCopy`, the account move and the deletion of a diagram in the list touch links as well (`git grep -n "fileLinks\|FileLinks"`). After each of them the kept bytes are those of the stamp, or gone.
- A diagram opened from the list shows the browser's copy, while the base is the file's: autosave writes the browser and leaves a changed file alone, so the two differ for a long time.
- The browser's own copy: what this tab opened or last saved. The recovery draft is made from exactly that, so the draft names it (its `savedAt` and bytes): a draft restored after another tab saved needs the old one. Drafts are keyed by the diagram, so a second tab writes over the first one's: see `recovery-drafts.ts` and keep that as it is.
- A crash between the file's write and the store: the stamp is then the old one, the file looks changed, and its merge finds nothing to do. So the file is always written first.
- Bytes are kept as they were read or written, not written anew.
- **First, in a commit of its own: D26.** Today `leave_own_text` in `merging/merged_text.rs` lets the other's text through unread. Read it before the merge is accepted, in the way both requests wait for a text already (D25), and refuse with `code_has_errors` when it has errors and `mine` changed the schema, the name or the description since `base`. With nothing changed on my side it is still taken byte for byte, error included. Rust tests: both of these, and the case with my table drawn and the error mended afterwards, which shows what the refusal prevents. Take the line "Known and left" out of Handoff then, and say it in `09-core-interface.md`.
- The run on `238b516d` is the first that measures `core.wasm` since part 3. Hold your first push until `js`, `rust (ubuntu-latest)`, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` on it have ended, and mend what they show in a commit of its own. Write this part meanwhile.
- If `core.wasm` is over 501,000 bytes, make the merge smaller where it is easy, then raise the budget by what is needed with about 500 bytes of room for #1530, and write the numbers in Handoff.
- Heavy cargo runs stay in CI: on the laptop only the test file you work on.
- #1512 (own AI keys) and #1519 (the lock) merge before this task. Merge develop in with a push you make anyway, not for its own sake, unless the pull request conflicts.

## Code

Files: `apps/web/src/lib/storage/browser-database.ts`, `file-links.ts`, `recovery-drafts.ts`, `browser-storage.ts`, `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`, their tests, `apps/web/tests/e2e/merge-base.spec.ts` (new), `docs/plans/06-data-model.md` where the stores are described.

1. **The store `linkedFileBases`**, keyed by the diagram, with one step of the upgrade.
2. **`FileLinks.keepBase(diagramId, stamp, bytes)`** in place of `updateStamp`, and `readBase`; `remove` takes both.
3. **Storage that is full or blocked**: the save is good, the base is gone, nothing is said.
4. **`baseOfBrowserCopy`** in the controller and in the draft.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-19.1 has Vitest tests that name it for each way a file is met, and a Playwright test with a reload.
- A database of version 3 with links opens, and its links have no base until the next save.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No test of PG-09 changed what it expects.
- Tick this part in README Status and rewrite README Handoff.
