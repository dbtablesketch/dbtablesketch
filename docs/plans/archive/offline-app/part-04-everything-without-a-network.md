# Part 4: Everything without a network

## Goal

The app started without a network does what it does with one.

## Read first

1. This plan's README and part 3's Handoff.
2. PG-18 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. PG-10.2 in the same file, NV-12 in `01-canvas-editor.md` and IM-16.5 in `03-import-export.md`.
4. Part 3's Handoff.
5. The files the Code section names.

## Known facts

- `offline-feature-tour.spec.ts` and `offline-pages.ts` in `apps/web/tests/e2e/` have the steps of PG-10.2, where the page was loaded before the network went. Share them; here the page itself starts without one, so the server is stopped, the tab is closed and a new one opened.
- The worker has every file of the build, the page's prefetch only some: `/tools/ai-prompts` and `dbml.wasm` are loaded when they are needed and must come from the worker.
- The PDF writer runs in a worker of its own with fonts, and the core's workers start from Blob URLs: each request they make goes through the service worker of the page that started them. Look that each module is served with `application/wasm`, or `compileStreaming` fails.
- What needs a network today: importing from a GitHub address (IM-16.5), links to the website (docs pages, download, source code), and a snapshot link needs none. `git grep -n "fetch(" -- apps/web/src/lib` finds the rest that the static build has.
- Finding a docs page is the palette's Help group (NV-12); opening it leads to the website, which the browser answers with its own page when there is no network. Say it in the palette only if NV-12 has a place for it; otherwise leave it.
- "Installed or in a tab": the installed window is the same page with `display-mode: standalone`, which Playwright cannot install. A persistent context at the manifest's `start_url` with that media feature emulated is the test (verify), and Handoff says that a person has not looked at an installed one.
- **Commit, and do not push**, in place of every other line about pushing: the run on `82912686` is still open (no failure at 12:53). Do not wait for it. Look at its `js` and `offline app` jobs once more right before you end; when they have a result, mend what it shows and write the two numbers into Handoff. Else leave both to part 5.
- What needs fixing in the app is most likely small, since the tests cannot run here: write them from the steps that `offline-feature-tour.spec.ts` already has, and say in Handoff which are most likely to fail first.
- `guided-tour` (#1547) adds `/tour` and leaves its prefetch to this branch: when both are in develop, `/tour` has to open without a network too. Only note it for part 6, the page is not on this branch.

## Code

Files: `apps/web/tests/offline/offline-editing.spec.ts`, `offline-imports-and-exports.spec.ts`, `offline-tools.spec.ts` (new), shared steps in `apps/web/tests/e2e/`, and whatever the tests find missing.

1. **A start at each address** of the criterion with the server stopped: the start page, a saved diagram, `/tools/sql-to-diagram` and `/tools/ai-prompts`.
2. **The work**: a table, a line, Save, a reload, the diagram from the list; SQL and DBML pasted into Import; the first PNG, the first PDF and the first SQL of this browser; compare and history.
3. **The palette** finds a docs page.
4. **What needs a network says so** in words, each with a test: no endless spinner, no raw error.
5. **The server's log is empty** from its stop on, which the test's server knows best.

## Steps

1. `git pull` on `feat/offline-app`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-18.2 has Playwright tests that name it for each address and each kind of work.
- Every message that needs a network was looked at in the preview or in a test's picture.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- PG-10.2's tests still pass with workers blocked: the page's own prefetch is as good as before.
- Tick this part in README Status and rewrite README Handoff.
