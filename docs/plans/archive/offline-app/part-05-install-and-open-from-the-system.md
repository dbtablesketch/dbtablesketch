# Part 5: Install, and open from the system

## Goal

A person installs the app from its menu and opens a diagram with a double click on its file.

## Read first

1. This plan's README and part 4's Handoff.
2. PG-18 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. PG-09.1, PG-09.5 and PG-09.10 in the same file.
4. Part 1's Handoff, for the manifest.
5. The files the Code section names.

## Known facts

- `beforeinstallprompt` can come before the app's code runs, and once only: a few lines in the static build's page keep it (`withManifestLink`), and call `preventDefault()`, so that a phone shows no bar of its own. The event works for one `prompt()`; after a refusal the browser may send another. `appinstalled` takes the entry away, and so does `display-mode: standalone`.
- Commands are in `apps/web/src/lib/commands/command-registry.ts` and `editor-commands.ts`, the menu in `apps/web/src/lib/features/shell/menu-bar.svelte` (`help: [...]`), and the palette takes commands from the same registry. An entry that is not there today has a pattern: look how one is left out on a server. The start page has a menu or a palette of its own: look what it has of Help.
- `file_handlers` in the manifest: `action` within the scope, `accept` with a media type of our own and `[".dbts.json"]`, and `launch_type: "multiple-clients"`, with which the browser starts one window for each file. Desktop Chromium only, and it asks before the first file.
- Whether each system matches an ending of two parts was not found in any source (verify, D33): try Chromium's own rules for the ending in its source, and write in Handoff what is known. The criterion forbids `.json`, so if it does not match, opening from the app stays the way there, and the docs task must not promise it.
- `window.launchQueue.setConsumer` gets `launchParams.files`, which are `FileSystemFileHandle`s, as from a drop: `droppedFile` in `apps/web/src/lib/storage/file-storage.ts` and `openFileInEditor` in `apps/web/src/lib/features/diagrams/open-file-command.ts` do the rest, link and stamp included. The queue keeps the files until somebody asks. The question of the first visit (PG-11.4) must not lie over the opened diagram.
- Several files in one start are a case for browsers that ignore `launch_type`: the first opens here, the others as `openFileInNewWindow` in `file-transfer.ts` does it. Without a click a browser may block those windows: then a message names the files that were not opened.
- After a reload of the start page the browser may hand over the same file once more (verify): opening it twice must do no harm.
- **Commit, and do not push**, in place of every other line about pushing: the run on `82912686` is still open. At 13:01 it had 38 checks passed, `performance` and `wasm` among them, and none failed; `js` and `offline app` had not run. Look at it once more right before you end and mend what it shows.
- `guided-tour` (#1547) part 4 runs beside this part and puts its card on both start pages, and its branch has Help > Take the tour in `menu-bar.svelte`, `command-registry.ts` and `editor-commands.ts`. Keep your changes in those files and in `browser-diagram-list.svelte` small and in a place of their own; that branch merges after this one.

## Code

Files: `apps/web/src/lib/features/offline-app/install-app.svelte.ts`, `launched-files.ts` (new, with tests), `apps/web/src/lib/web-app-manifest.ts`, `apps/web/src/lib/commands/command-registry.ts`, `editor-commands.ts`, `apps/web/src/lib/features/shell/menu-bar.svelte`, `apps/web/src/lib/features/diagrams/browser-diagram-list.svelte`, the design preview, `apps/web/tests/offline/install-app.spec.ts`, `launched-files.spec.ts` (new).

1. **`InstallApp`**: `isOffered`, `install()`; the entry "Install app" in Help and in the palette while it is offered, in the preview with `?show=install-app`.
2. **The manifest's `file_handlers`**, with a unit test that `.json` alone is nowhere in it.
3. **`openLaunchedFiles`** on the start page, loaded once `launchQueue` is there and not before.
4. **A file that cannot be opened** (another JSON, a newer format, no permission) says what File > Open says.

## Steps

1. `git pull` on `feat/offline-app`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-18.6 and PG-18.7 have Playwright tests that name them, with a made-up event and queue.
- A test shows that nothing of it is on a server's build or in a browser without the two interfaces.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The entry is in the preview and the editor at the same place, with the same icon and words.
- Tick this part in README Status and rewrite README Handoff.
