# Part 3: A new version

## Goal

A release reaches people when they want it, and breaks no open tab.

## Read first

1. This plan's README and part 2's Handoff.
2. PG-18 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. PG-08.3, PG-08.4 and PG-08.6 in the same file.
4. Part 2's Handoff.
5. The files the Code section names.

## Known facts

- The browser looks for a new worker by itself at each navigation. `registration.update()` is for a window that was open for long and is shown again: at most once an hour for all tabs together, so the time is in `localStorage` under a `storageName`.
- A new worker waits by itself while a page of the app is open. It takes over only after the message that Reload sends (`skipWaiting`), and then for every tab at once: the others go on running the old code and ask the new worker for old files, which it still has (D4). When all tabs were closed, the browser changes over at the next start without a question.
- A lock's `clientId` in `navigator.locks.query()` is the `id` the worker sees in `clients.matchAll()`, so the worker can tell a page that holds no lock yet; `includeUncontrolled` finds the pages it does not control. A tab that was loaded a moment ago has none for a short time: then nothing is deleted, and the next start tries again.
- Reload with unsaved changes would bring up the browser's own question (PG-08.4), although nothing is lost: write the draft first and wait for it (`recovery-drafts.ts`), then leave without the question. `isLeaveConfirmed` in `apps/web/src/lib/features/shell/diagram-editor.svelte` is how the editor does that today. After the reload the draft is offered (PG-08.3). A linked file that is being written finishes first.
- A text that is not kept anywhere (an open dialog, an import that was pasted, an edit in the code that has an error) is lost with a reload: the message waits, so the person decides. It does not take the focus.
- The new worker's page and files come from the new cache; the tab that reloads must not meet the old one: wait for `controllerchange` before `location.reload()`, with a limit of a few seconds.
- Messages of the app are toasts (`@dbtablesketch/ui/components/ui/sonner`). This one stays until it is answered, once for each version and tab, and is not shown while presenting. `en.ts` and the files beside it have the words.
- The design preview shows every look first (`/d/online-shop?show=...`).
- This part does not wait for `merge-changes` to be in develop any more, in place of what the README says (owner, 2027-01-01: the time of waiting for CI is used for building). Its code is written, so merge its branch in first: `git merge feat/merge-changes -m "chore:[#416] merge feat/merge-changes into feat/offline-app"`. Two small conflicts, in `CHANGELOG.md` and `docs/plans/06-data-model.md`: keep both sides. This branch merges after that one; change nothing that it brought.
- **Commit, and do not push**, in place of every other line about pushing: a push cancels the run on `82912686`, which is the first to build the worker. Say in Handoff what has not run. The adviser pushes once that run is read.
- `guided-tour` part 2 runs beside this part and adds a storage in memory: leave `storage/storage-context.ts` alone, and keep what you change in `diagram-editor.svelte` small.
- Begin with the check runs of `82912686`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/service-worker/index.ts`, `old-versions.ts` (new), `apps/web/src/lib/features/offline-app/new-version-state.svelte.ts`, `new-version-message.svelte` (new), `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/features/diagrams/browser-diagram-list.svelte`, `apps/web/src/lib/i18n/` (new file for this feature), the design preview, `apps/web/tests/offline/new-version.spec.ts`, `old-tab.spec.ts` (new).

1. **Looking for it** as the facts say, and `NewVersionState` that knows of a waiting worker, also of one that was waiting before this page opened.
2. **The message** "A new version is ready." with Reload, on the start page, in the editor and on the tools pages; `?show=new-version` in the preview.
3. **Reload**: draft written, worker told, change waited for, page loaded. In the other tabs nothing happens but that their message goes away; Reload there loads the page.
4. **`deleteOldVersions()`** by D4, when the worker starts to serve and after each page that tells it that it is idle.
5. **A file that fails**: `failFile` of the test's server answers 404 and, in a second test, a broken connection; the old version goes on, whole, without a network too, and no cache of the failed one is left. The next look installs it.

## Steps

1. `git pull` on `feat/offline-app`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-18.4 has Playwright tests that name it for the offer, a draft that is offered again, the hour, and the failed file.
- PG-18.5 has a Playwright test that names it: the old tab's PDF is written from a file that only the old build has, with the server at the new one.
- After the last old tab was closed its cache is gone by the next start but one.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No path leads to `location.reload()` without a click.
- The two apps of the site were tested side by side: neither deletes the other's cache.
- Tick this part in README Status and rewrite README Handoff.
