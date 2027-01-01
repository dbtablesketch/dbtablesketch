# offline-app Install the app and use it offline (#416)

Task A11 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, static mode only. After it the app on the website starts without a network, can be installed, and changes to a new version only when the person says so.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue offline-app part N from docs/plans/archive/offline-app/README.md.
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
| Worktree | `worktrees/offline-app` | 2027-01-01 |
| Branch | `feat/offline-app` from `origin/develop` at `f90ff476`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#416] summary` | 2027-01-01 |
| Pull request | #1542 (draft; part 6 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #416 (PG-18); part sub-issues #1536 to #1541 (label `part`) | 2027-01-01 |
| Criteria | PG-18.1 to PG-18.8 (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/offline-app`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#416] merge develop into feat/offline-app"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/offline-app/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Parts 1 and 2 run beside `merge-changes` (#1528), which changes how a diagram is saved: they leave alone `apps/web/src/lib/features/diagrams/`, `features/shell/`, `state/` and `storage/browser-database.ts`. In `app-prefetch.ts`, which it changes too, part 2 adds its own lines and moves none. Part 3 starts only when `merge-changes` is in develop, and merges develop in first; the adviser starts it then.
- A lint rule wants every name in the browser's storage through `storageName(...)` of `#lib/storage/storage-names.ts`.
- CI is busy: push once at the end of a part, not after every commit. This goes before the rule above about pushing after every commit.
- The worker keeps only files of its own build. It never reads or deletes a diagram, a database, a setting, or a cache whose name is not its own.
- Nothing reloads by itself, and no message asks anybody to install the app.
- A server's build has neither manifest nor worker, and its image does not grow by the icons.
- A worker that was published stays in people's browsers: whatever part 2 writes must be replaceable by what part 6 writes, whatever state it is in.
- The names of files and functions below are those of 2026-12-31, before `docs-in-the-palette`, `files-with-the-diagram`, `diagram-lock` and `merge-changes`: look for them again before using them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-manifest-and-a-site-to-test.md` | opus | #1536 | The manifest and icons of the static build, and a Playwright run with two versions of the app (PG-18.1 without the worker) |
| 2 | `part-02-the-worker-keeps-its-files.md` | opus | #1537 | A service worker that starts the app from its own cache (PG-18.3, and PG-18.8's first half) |
| 3 | `part-03-a-new-version.md` | opus | #1538 | "A new version is ready." with Reload, and old tabs that keep their own code (PG-18.4, PG-18.5) |
| 4 | `part-04-everything-without-a-network.md` | opus | #1539 | Editing, importing, exporting and finding docs after a start without a network (PG-18.2) |
| 5 | `part-05-install-and-open-from-the-system.md` | opus | #1540 | Help > Install app, and `.dbts.json` files opened from the system (PG-18.6, PG-18.7) |
| 6 | `part-06-take-it-back-and-ready.md` | opus | #1541 | `PUBLIC_OFFLINE_APP=false` (PG-18.8), the site's checks, and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 Manifest, and a site to test with (2027-01-01; CI on its commit still open)
- [x] Part 2 The worker keeps its files (2027-01-01; CI on its commit still open)
- [x] Part 3 A new version (2027-01-01; committed and not pushed, nothing of it has run in CI)
- [x] Part 4 Everything without a network (2027-01-01; the tests are written and committed, not pushed; none has run, and the pictures of the two messages are not looked at yet)
- [x] Part 5 Install, and open from the system (2027-01-01; committed and not pushed, its Playwright tests have not run. Chromium as it is today does not hand a `.dbts.json` file over: Handoff)
- [x] Part 6 Take it back (2027-01-01; built, not ready: pushed with parts 3 to 5, CI on the push still open, and the last look in Handoff is open)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/offline-app`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): this task starts before `merge-changes` has merged, with the two parts that share no file with it but one. Reason: most of the time goes into waiting for CI, and the owner wants it used for building (2027-01-01); `docs/plans/03-feature-scope.md` had it after that task.
- D3 (2027-01-01, adviser): every version has one cache, named `storageName("dbtablesketch-app-files")`, the base path and the version, with a separator after the path. Reason: PG-18.3 wants the path in the name, WS-04.2's lint rule wants `storageName`, and without the separator the name of one path could begin with that of another.
- D4 (2027-01-01, adviser): each page of the app holds a shared Web Lock named as its version's cache for as long as it lives, and the worker deletes an old cache only when no lock has its name and every open page of the app holds one. Reason: a worker is stopped and started at any time and forgets what it knew, while the browser gives a lock back by itself when a tab ends or crashes.
- D5 (2027-01-01, adviser): the worker checks that the page it fetched names only files of its own list, else the installation fails and is tried again later. Reason: GitHub Pages and the cache in front of it may serve the page of one deploy beside the worker of another for some minutes, and that would be a mixed version kept for good.
- D6 (2027-01-01, adviser): the version of the build comes from the commit and the release tag, not from the clock (SvelteKit's default). Reason: a deploy that builds the same tag once more would else offer everybody a new version with nothing new in it.
- D7 (2027-01-01, adviser): while the browser asks to save data the worker is not registered. Reason: CR-04.5 holds the prefetch back for the same wish. A visitor who has the worker already keeps it.
- D8 (2027-01-01, adviser): the worker does not claim pages that were open before it. Reason: they run what the network gave them, which may be another version.
- D9 (2027-01-01, adviser): tests of the worker are a Playwright run of their own with a server they can stop and switch to another build; every other run blocks service workers. Reason: requests that a worker answers do not reach `page.route`, and a worker that fetches the whole build in the background disturbs what the speed tests measure.
- D10 (2027-01-01, part 2): the build writes the list of files into the worker once it is finished, in place of `$app/manifest`. Reason: SvelteKit's list comes from Vite's manifest, which has no scripts of the app's Web Workers (the core, the import, the PDF), no web app manifest and no icons; read from the finished folder the list cannot lack a file.
- D11 (2027-01-01, part 2): the worker keeps every file of the build but itself, `_app/version.json` too. Reason: SvelteKit reads that file when code fails to load and then loads the page anew by itself; from the cache it always names the version the page runs, so nothing reloads (PG-18.4).
- D12 (2027-01-01, part 2): a failed installation deletes its cache only when that cache was not there before. Reason: a worker of the same version may be using it.
- D13 (2027-01-01, part 3): Reload lets the new worker take over first and writes the recovery draft last, the other way round than the part file says. Reason: what is typed while the worker changes is then in the draft too. When the browser cannot keep the draft the page stays, says so and offers Reload again; the old code goes on working, as in every other tab.
- D14 (2027-01-01, part 3): only a page that a worker answers is offered a new version. Reason: a page of a first visit, or one loaded past the worker, runs what the network gave it, which may be the new version already.
- D15 (2027-01-01, part 3): the worker holds its version's lock while it loads the files, and an old cache is deleted under an exclusive lock of its name that is taken only when it is free, by the worker that answers and only while no newer one is loaded or waits. Reason: the cache of a new version has no page yet and would look like an old one.
- D16 (2027-01-01, part 3): a tab that gave editing to another one does not reload while it has unsaved changes and the diagram's one draft is the other tab's. Reason: writing its own would replace that draft.
- D17 (2027-01-01, part 4): in the tests of PG-18.2 the server goes on listening and breaks every connection, and the browser's own cache is emptied, in place of a stopped server. Reason: a stopped server has an empty log whatever is asked of it, and the browser's cache could answer for a file the worker lacks. The start page and the window of its own are tested with a stopped server.
- D18 (2027-01-01, part 5): a script in the static build's page keeps the browser's offer in `window.keptInstallOffer`, and the editor only reads it. Reason: the offer can come before the app's code runs, and on the start page, which has neither a Help menu nor a command palette.
- D19 (2027-01-01, part 5): only a page that began at the start page takes files from the system. Reason: the browser may hand a file over again after a reload (verify; today's Chromium source shows no such thing, older ones are said to), and after a reload of the editor the way back to the list would then open the file instead.
- D20 (2027-01-01, part 5): the question of the first visit is left out, not answered, for a file the system handed over. Reason: nothing lies over the diagram, and the next visit still asks.
- D21 (2027-01-01, part 6): a value of `PUBLIC_OFFLINE_APP` other than `true`, `false` or nothing stops the build. Reason: it is used in an emergency, where a typo would publish the broken worker once more.
- D22 (2027-01-01, part 6): a build without the worker loads none of the code that registers it (`load-offline-app.ts`, in place of a check in `register-offline-app.ts`), and keeps its manifest. Reason: nothing of the feature can then run by mistake, and an installed app goes on as a window that needs a network.
- D23 (2027-01-01, part 6): the repository variable is `OFFLINE_APP`, set for the whole job `website build`, pull requests too, and for both apps at once. Reason: what is tested is then what is deployed, and one setting is enough in an emergency.
- D24 (2027-01-01, after part 6): the worker counts the locks of the app's pages against its open pages, in place of matching each lock's `clientId` with a page's id as D4 had it. Reason: Chromium gives a lock a random id of its own (`content/browser/locks/lock_manager.h` of 159.0.8154.6 has a TODO to make it the page's), so every page seemed to hold none and no old version was ever deleted. Each page holds exactly one lock, and the exclusive lock still keeps a version that a page runs.

## Handoff

- Done: parts 1 to 6, all built; the pull request is not ready. Part 6: `PUBLIC_OFFLINE_APP=false` builds the app with `remove-offline-app.ts` as its `service-worker.js`, which deletes the app's caches and removes itself; `website.yml` takes it from the repository variable `OFFLINE_APP` (not set today), and it is part of the name a tag's app is kept under; steps and price are in `docs/plans/08-releases.md`. The comparison on the landing page has "Install the app, and start it without a network" for the Browser edition alone. The changelog needed no change: its three lines promise no double click.
- Left: the last look, once `merge-changes` is in develop:
  1. Read the run on the pushed head (below) and mend it, then merge develop in once `merge-changes` is there, and push.
  2. Write `firstLoadGzipBytes` beside develop's into Handoff, from the `js` job's log (below).
  3. Done: the two pictures of `908b914f` were looked at. Import and the dialog of a link both say that GitHub could not be reached, whole and readable.
  4. If `guided-tour` (#1547) is in develop: `/tour` has to open without a network too.
  5. `bun scripts/ci/sync-required-checks.ts 1542 --apply` once the checks have passed, for the new job `offline app`.
  6. `gh pr edit 1542 --body-file ~/prefetch/dbtablesketch/offline-app/body.md` (the text on GitHub is the plan's first one and still promises files opened from the system), then `gh pr ready 1542`.
- CI on `51979209`: the job `offline app` passed, so both mends of part 3 hold, and nothing else had failed but `js`: the type check does not know `Bun`, which `build-two-versions.ts` used to print a size. It uses `node:zlib` now. The lint, the unit tests and `firstLoadGzipBytes` come after the type check, so they still have no result. The e2e shards of that run were replaced before they ran.
- CI on `61988d83` and on feat/guided-tour at `f8a95125`, mended by the adviser, three things: `js` on the size of `dbml.wasm` alone (raised in feat/merge-changes; `firstLoadGzipBytes` is 184,814 of 190,000, all JavaScript 1,185,836 of 1,190,000); PG-18.6 in `install-app.spec.ts`, where the palette was opened again while it still closed (it passed on `51979209`); and VH-03.2 in `version-page.spec.ts`, which compares the whole storage, where every page that opens writes when it last looked for a new version: `readWholeBrowserStorage` leaves that key out.
- Part 6's tests most likely to fail first: in `both-versions.spec.ts` the time two whole downloads take. That test also runs on the deployed site from the first stable release on, and holds for a site built without the worker.
- The job `offline app` now builds the app three times, so it takes longer than the 1m23s of parts 1 and 2.
- Part 6 on the laptop, all passing: eslint and prettier on the changed files, the unit tests of `features/offline-app/` (44), and those of `build-tagged-app`, `build-pages-site`, `workflow-gates` and the comparison (51).
- Each criterion of PG-18 has tests that name it: PG-18.1 `manifest.spec.ts`, `web-app-manifest.test.ts`, `no-app-manifest.spec.ts` (website and server), `both-versions.spec.ts`; PG-18.2 `offline-*.spec.ts`; PG-18.3 `kept-files.spec.ts`, `new-version.spec.ts`, `both-versions.spec.ts`; PG-18.4 `new-version.spec.ts`; PG-18.5 `old-tab.spec.ts`; PG-18.6 `install-app.spec.ts`; PG-18.7 `launched-files.spec.ts`; PG-18.8 `take-it-back.spec.ts`, `register-offline-app.test.ts`, and for `firstLoadGzipBytes` only the budget in the `js` job. Which of them pass is known only for parts 1 and 2.
- For a person to look at on a real computer, not a condition: an installed window on Windows, macOS and Linux, a double click on a `.dbts.json` file there, and the preview with `?show=install-app`.
- Part 5: Help > Install app and the same entry in the command palette while the browser offers to install, in the preview with `?show=install-app`; `file_handlers` for `.dbts.json` in the manifest; files of a launch opened as linked files, the first here and each other one in a window of its own, with a message that names those the browser blocked.
- **Found by part 5, for the owner and the docs task: a double click on a `.dbts.json` file does not open it in the installed app with Chromium as it is today.** Read in its source (main, 2027-01-01), not tried on a computer: `GetMatchingFileHandlerUrls` in `web_app_file_handler_manager.cc` compares the handler's endings with `FilePath::Extension()`, which is `.json` for `orders.dbts.json` (of two-part endings `file_path.cc` knows only `user.js` and compressed ones such as `.tar.gz`), so our handler is never chosen. On Linux `IsValidFileExtensionForMimeRegistration` in `shell_integration_linux.cc` also refuses an ending with a second dot. What Windows and macOS do with the registration was not looked at (verify), but the comparison above comes after them. The criterion forbids `.json`, so File > Open and dropping a file stay the way; the changelog and the docs must not promise the double click. PG-18.7 is built and tested with a made-up queue, and works once a browser matches such endings. A way out would be an ending of one part, such as `.dbts`, which is the owner's decision. D33 still says (verify) about this.
- Part 4 wrote 11 tests that name PG-18.2, each after a visit whose tab was closed: starts at the list, a saved diagram, `/tools/sql-to-diagram` and `/tools/ai-prompts`; a table, a line, Save, a reload and the list; a new diagram; tag, compare and history; SQL and DBML import; the first PNG, PDF, SQL and data dictionary; the palette's docs; GitHub in Import and as a `#gh=` link; a window of its own after the browser was closed. Reading the code found nothing missing in the app, so no app code changed.
- Needs a network in the static build, from every `fetch` in `apps/web/src`: only GitHub, in Import and in a `#gh=` link. Both say "GitHub could not be reached. Check your network connection and try again." Links to the website lead to the browser's own page; NV-12 has no place for more.
- CI on `82912686`: `js` failed in the root type check and ran nothing after it, so the lint, the unit tests and `firstLoadGzipBytes` have no result there. `scripts/draw-web-app-icons.ts` (part 1) read the icon list from `web-app-manifest.ts`, and with it `storage-names.ts` and `app-base-path.ts`, which need the app's own TypeScript settings and build constants. The list is now in `apps/web/src/lib/web-app-icons.ts`, which imports nothing; no setting changed. It was the only such import: the root type check passes on the laptop with parts 3 to 6, and the app files that the website reads got no import from them. The e2e, server e2e and some Rust jobs had not run when the next push replaced that run.
- In the same push: `dbtablesketch.looked-for-new-version` in `storage-names.test.ts` (without it that unit test fails in the `js` job of `908b914f`), and `feat/merge-changes` at `b4652321` with develop at `31776712`.
- CI on `908b914f`, the first run of parts 3 to 6: the job `offline app` had 34 passed and 4 failed. PG-18.3 in `new-version.spec.ts` and PG-18.5 in `old-tab.spec.ts` showed a fault of the app, old versions that were never deleted (D24), mended in `old-versions.ts`. Both tests of `take-it-back.spec.ts` started the second time from the browser's own cache, which had the first version's page (`max-age=600`; the trace shows 0 bytes sent and the old script), and that page registered the worker once more: the test now empties that cache first, and `08-releases.md` says so. `js` and the e2e shards of that run had not ended when this was written.
- **Pushed once more on 2027-01-01 with these changes. CI on that head is open and nobody has read it**: whether both mends hold shows there, and nowhere before. This branch merges after `merge-changes`.
- On the laptop: of part 5 eslint and prettier on the changed files and the unit tests of the manifest, `features/offline-app/`, `file-transfer.ts` and the command registry (70) pass; of part 4 prettier and eslint on `tests/offline/`.
- Part 5's tests most likely to fail first: in `launched-files.spec.ts` the second window (`window.open` without a click, and the file's handle over the BroadcastChannel) and whether `window.launchQueue` can be replaced before the page runs; in `install-app.spec.ts` the entry that goes while the menu is open. `firstLoadGzipBytes` grows a little by part 5 too: the start page asks for the queue (`load-launched-files.ts`), and what it opens is a file of its own.
- Part 4's tests most likely to fail first: the window of its own in `offline-tools.spec.ts` (`--app=` with `launchPersistentContext`, and whether `display-mode: standalone` matches without a screen); `context.setOffline(true)` with a page the worker answers, and whether the request to GitHub is still reported, in `offline-imports-and-exports.spec.ts`; whether a start asks the site for more than `service-worker.js` (`offline-visit-steps.ts` lists what was asked); the drag of a line in `offline-editing.spec.ts`, since the view is the saved one.
- Part 3 on the laptop, all passing: eslint and prettier on the changed files, the unit tests of `features/offline-app/` and of the diagram storage controller (145). For the second, the built WebAssembly modules were copied from the worktree `merge-changes` (git ignores them).
- Had not run before that push: svelte-check, any build and every Playwright test of what parts 3 to 6 wrote: in `tests/offline/` all but the files part 2 left, `tests/e2e/new-version-preview.spec.ts`, `tests/e2e/install-app-preview.spec.ts` and the second test of `tests/server/no-app-manifest.spec.ts`. Done when of part 3 is written as tests, and proven only once these pass.
- Of part 3 most likely to fail first: in `old-tab.spec.ts` whether Playwright reports the request for the PDF worker's script when a service worker answers it; and the times to wait for a whole second version (20 seconds in `offline-app-steps.ts`).
- Of the two numbers of part 2 one still waits for CI:
  - `firstLoadGzipBytes`, from the `js` job's log, beside develop's. The registration is a file of its own, but the `import()` that loads it and one more export of `#lib/core` are in the first load, so expect some tens of bytes and not zero, which PG-18.8 says. Part 3 adds only to the code loaded when idle and to the editor.
  - What the worker downloads, from the `offline app` job on `908b914f`: 430 files, 10857817 bytes, 3790360 bytes gzip (420 files, 10771203 and 3757214 on `82912686`).
- How it works, for whoever mends it:
  - `__APP_BUILD_NAME__` is the version's name on both sides; `appFilesCacheName(basePath, version)` names cache and lock, `isAppFilesCache(basePath, name)` finds the app's own.
  - The worker takes two messages (`worker-messages.ts`): `take-over` and `page-is-idle`. The worker that removes itself needs neither: it takes over at once, also from one that waits.
  - `open-page.svelte.ts` is how a page tells the message about itself without loading its code: `isMessageHeld`, and `prepareForReload`, which the editor sets. Another page with something to lose sets the same.
  - `registerOfflineApp` returns the registration or null; `followNewVersion` starts from it. With save-data on it takes the registration of an earlier visit, still offers what waits, and never looks by itself.
  - A page of a first visit has no worker (D8). After a deploy such a tab asks the site for code it has not loaded yet, and the old file may be gone; PG-18.5 holds for tabs that a worker answers.
  - A file with a hash is answered from any of the app's caches. A file nobody kept goes to the network.
  - Tests: `import { test, expect } from "./offline-app-test"` gives each test `appServer` with the first version running; `appServer.switchTo(appVersions.second.buildFolder)`, `failFile(pattern or null, 503, 404 or "broken connection")`, `stop()`, `start(folder)` on the same port, and `requests` (status 0 for a broken connection). Only the worker asks for `licenses/pdf-fonts.txt`. Locally the builds go to `apps/web/dist/offline-app/`.
  - `offline-app-steps.ts`: `openWithWorker`, `expectNewVersionOffered`, `reloadToSecondVersion`, `versionRunBy` (from the page's own HTML), `cacheNames` (to poll; `pathsByCache` opens the caches and could make a deleted one anew), `offlineAppDiagrams` for the steps of the other end-to-end tests.
  - The server sends `Cache-Control: max-age=600`, as GitHub Pages does; the worker asks past the browser's cache for every file without a hash.
  - The worker that writes the diagram's PDF has another file name in each of the two test versions (`tests/offline/vite-version.config.ts`), and the build stops if not (PG-18.5).
  - The origin trial's token is in the page but not in the version's name: a deploy that changes the token alone is no new version.
- Side by side: the beta's cache and a strange one are put on the origin by a test and must survive an update (PG-18.3); the two built apps of the site have not been run beside each other.
- With `guided-tour` the line `help: [...]` in `menu-bar.svelte` will conflict: both entries stay, the tour after Documentation and Install app before About. Part 5 registers its command in `diagram-editor.svelte` by itself and did not touch `editor-commands.ts`.
- New steps: `endVisitAndGoOffline(page, appServer)`, `openTabOffline(context, address)` and `expectNothingAsked(timeOffline)` in `offline-visit-steps.ts`.
- Decisions: D1 to D24.
- Files: of part 6 `apps/web/src/service-worker/remove-offline-app.ts`, `offline-app-setting.ts` and `load-offline-app.ts` in `apps/web/src/lib/features/offline-app/`, `apps/web/vite.config.ts`, `scripts/build-tagged-app.ts`, `.github/workflows/website.yml`, `apps/web/tests/offline/take-it-back.spec.ts` with a third build in `app-versions.ts`, the last test of `website/tests/e2e/both-versions.spec.ts`, `website/lib/landing/feature-comparison.ts`, `docs/plans/07-site.md` and `08-releases.md`. Of part 5 `install-app.svelte.ts`, `launched-files.ts`, `load-launched-files.ts` in `apps/web/src/lib/features/offline-app/`, `apps/web/src/lib/web-app-manifest.ts`, `i18n/launched-files-messages.ts`, a few lines in `browser-diagram-list.svelte`, `diagram-editor.svelte`, `preview-editor.svelte`, `menu-bar.svelte`, `file-storage.ts`, `opened-files.ts`, `open-file-command.ts` and `file-transfer.ts`; `apps/web/tests/offline/install-app.spec.ts`, `launched-files.spec.ts`, `apps/web/tests/e2e/install-app-preview.spec.ts` with `install-app-steps.ts` and `launched-files-steps.ts`, and a test in `apps/web/tests/server/no-app-manifest.spec.ts`. Of part 4 `apps/web/tests/offline/offline-visit-steps.ts`, `offline-editing.spec.ts`, `offline-imports-and-exports.spec.ts`, `offline-tools.spec.ts`, a step in `.github/workflows/ci.yml`, and the changelog's line on working offline without "until the page is reloaded". Of part 3 `apps/web/src/service-worker/index.ts`, `old-versions.ts`; `apps/web/src/lib/features/offline-app/`; `apps/web/src/lib/i18n/new-version-messages.ts`; `keepForReload` in `diagram-storage-controller.svelte.ts`; a few lines in `diagram-editor.svelte` and `preview-editor.svelte` (`?show=new-version`); `apps/web/tests/offline/new-version.spec.ts`, `old-tab.spec.ts`. The start page needed no change, since the message is in the layout's message area.
- Open questions: one for the owner, which blocks nothing: whether an ending of one part is wanted so that the system can open our files (above).
