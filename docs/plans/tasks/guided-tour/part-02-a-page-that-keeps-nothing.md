# Part 2: A page that keeps nothing

## Goal

A person can do anything on `/tour`, and afterwards nothing is there.

## Read first

1. This plan's README and part 1's Handoff.
2. NV-10 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The tour.
4. `apps/web/src/routes/draw/+layout.svelte`, the pattern to copy.
5. Part 1's Handoff.
6. The files the Code section names.

## Known facts

- `provideAppStorage` and `provideDiagramPlace` in `apps/web/src/lib/storage/storage-context.ts`: the layout of `/tour` provides its own below the root's. `AppStorage` holds `diagrams`, `recoveryDrafts`, `fileLinks`, `files`, `persistence` and `versions`; `RecoveryDrafts` and `FileLinks` are classes over IndexedDB, so their types become interfaces, or the database is one in memory with the same calls. `merge-changes` added what a linked file was last read as.
- The editor also keeps things past the storage: `LayoutState` (it has `isRemembered: false` already, for the shared view), the view of a diagram in `viewport-state.svelte.ts`, `SavingPreferences`, `ViewPreferences`, unchanged templates, the tab lock, and whatever `git grep -n "storageName("` shows. Walk through that list and write in Handoff what each does on `/tour`.
- `apps/web/src/lib/features/templates/create-diagram-from-template.ts` makes the copy with a new id; its `save` gets the storage in memory.
- `/tour` has no diagram's id in its address, while the editor reads its addresses from the place, and `EditorHost` knows only the routes of the editor and the docs. View > Docs, a version's page and File > Switch diagram lead away from `/tour`: they are left out or not available there.
- Leaving asks nothing on `/tour`: no question of the browser (PG-08.4), no Save dialog. The question of the first visit (PG-11.4) is not asked there either.
- On a server the page is for people who are signed in, as the start page is; look how a page asks for that. The editor asks the server for the assistant, discussions, presence and notices when its place is a server's: with the kind `browser` it should ask nothing, and the test counts every request.
- The tools for an agent in the browser (`features/agent-tools/`) are not on `/tour`.
- Commands: `apps/web/src/lib/commands/command-registry.ts`, `editor-commands.ts` and `apps/web/src/lib/features/shell/menu-bar.svelte` (`help: [...]`); `help.docs` opens a new tab in the same way. The design preview gets the same entry.
- This part does not wait for `merge-changes` and `offline-app` to be in develop any more, in place of what the README says (owner, 2027-01-01: the time of waiting for CI is used for building). Merge the first one's branch in, its code is written: `git merge feat/merge-changes -m "chore:[#345] merge feat/merge-changes into feat/guided-tour"`. One small conflict, in `preview-editor.svelte`: keep both sides. This branch merges after that one; change nothing that it brought.
- **Commit, and do not push**, in place of every other line about pushing: a push cancels the run on `5a75722e`. Say in Handoff what has not run. The adviser pushes once that run is read.
- `offline-app` part 3 runs beside this part: it changes `diagram-editor.svelte` (the draft before a reload), the list of diagrams and `app-prefetch.ts`. Keep what you change in the editor small, and leave the other two alone.
- Begin with the check runs of `5a75722e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/routes/tour/+layout.svelte`, `+page.svelte` (new), `apps/web/src/lib/features/guided-tour/memory-storage.ts`, `tour-place.ts` (new, with tests), `apps/web/src/lib/storage/storage-context.ts`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/commands/`, `apps/web/src/lib/features/shell/menu-bar.svelte`, `apps/web/tests/e2e/guided-tour-keeps-nothing.spec.ts`, `apps/web/tests/e2e/guided-tour-from-help.spec.ts` (new), a server spec beside the other server tests.

1. **`createMemoryAppStorage()`** behind the interface of `AppStorage`, with the tests of the storage port run on it as well.
2. **`createTourPlace()`** with its own remembered names, which are kept in memory.
3. **`/tour`** opens the copy and shows part 1's steps over the real editor, with whatever stops part 3 has not placed yet left out.
4. **Help > Take the tour** and the palette, in a new tab with `noopener`.
5. **The tests** of NV-10.3 read IndexedDB, `localStorage` and `sessionStorage` before and after, not only the diagrams, and every request of a server.

## Steps

1. `git pull` on `feat/guided-tour`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- NV-10.2 and NV-10.3 have Playwright tests that name them, NV-10.3 on both builds.
- The storage of the browser is equal before and after a tour in which a table was added, saved, undone and exported, but for the answer to the card.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The editor asks nothing like "is this the tour": what differs is in the storage and the place.
- Tick this part in README Status and rewrite README Handoff.
