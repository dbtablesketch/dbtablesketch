# offline-app Install the app and use it offline (#416)

Task A11 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0, static mode only. After it the app on the website starts without a network, can be installed, and changes to a new version only when the person says so.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue offline-app part N from docs/plans/tasks/offline-app/README.md.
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
- [ ] Part 3 A new version
- [ ] Part 4 Everything without a network
- [ ] Part 5 Install, and open from the system
- [ ] Part 6 Take it back, and ready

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

## Handoff

- Done: parts 1 and 2. The static build has `service-worker.js`; the page registers it at the end of `prefetchAppCode` (not with save-data on, not in a frame) and holds its version's shared lock from the start of the prefetch. At installation the worker keeps every file or none, and from the next page on it answers the app's addresses with the kept page and files with their copies. A server's build has none of it.
- Run on the laptop, all passing: eslint and prettier on the changed files, the 17 unit tests of `features/offline-app/`, those of the storage names and the web app manifest, and `workflow-gates.test.ts`. Not run yet: any build, the type check (now also `tsc -p src/service-worker`) and every Playwright test, those of part 1 too.
- CI: when part 2 was pushed, nothing had failed on part 1's commit `eb7e428e`, but most of its jobs were queued, `js` and `offline app` among those without a result; the push cancels that run. CI on part 2's commit is open.
- Checked by the adviser on the worker's code, the Handoff and D10 to D12 were read; CI on the commit was still open
- Left: parts 3 to 6. Part 3 first reads the check runs of part 2's commit and fixes what failed. Most likely to need it: what part 1 named (`Page.getInstallabilityErrors` with `channel: "chromium"` in `manifest.spec.ts`, and the PDF worker's file name in `build-two-versions.ts`); the types of the worker's folder; and in `kept-files.spec.ts` whether `page.route` still answers GitHub's address on a page that has a worker (if not, try `context.route`).
- Two conditions of part 2 wait for numbers from CI, which part 3 writes here:
  - `firstLoadGzipBytes`, from the `js` job's log, beside develop's. The registration is a file of its own, but the `import()` that loads it and one more export of `#lib/core` are in the first load, so expect some tens of bytes and not zero, which PG-18.8 says.
  - What the worker downloads: the last line of `bun run build:offline-versions` in the `offline app` job, "The worker keeps N files: X bytes, Y bytes gzip".
- For the adviser: the job `offline app` is new, so `bun scripts/ci/sync-required-checks.ts 1542 --apply` has to run once its checks have passed.
- For the next parts:
  - `__APP_BUILD_NAME__` is the version's name on both sides; `appFilesCacheName(basePath, version)` names cache and lock, `isAppFilesCache(basePath, name)` finds the app's own. Nothing deletes an old cache yet and the worker has no `activate` and no `message` handler: that is part 3.
  - `KeptFiles` (`src/service-worker/kept-files.ts`) gets caches and fetch from outside. Its unit test is in `features/offline-app/kept-files.test.ts`, since the worker's folder has a worker's types.
  - A file with a hash is answered from any of the app's caches, so an old tab finds its code for as long as its cache is there (PG-18.5). A file nobody kept goes to the network.
  - The first page of a first visit has no worker (D8): a test that needs one waits with `waitForWorker(page)` and then loads a page. `offline-app-steps.ts` also has `pathsByCache` and `addressesOfBuild`.
  - `import { test, expect } from "./offline-app-test"` gives each test `appServer` with the first version running; `appServer.switchTo(appVersions.second.buildFolder)`, `failFile(pattern or null)`, `stop()`, `start(folder)` on the same port, and `requests`. Only the worker asks for `licenses/pdf-fonts.txt`, so failing it fails an installation and no page. Locally both builds go to `apps/web/dist/offline-app/`.
  - The server sends `Cache-Control: max-age=600`, as GitHub Pages does; the worker asks past the browser's cache for every file without a hash.
  - The worker that writes the diagram's PDF has another file name in each of the two test versions (`tests/offline/vite-version.config.ts`), and the build stops if not (PG-18.5).
  - The origin trial's token is in the page but not in the version's name: a deploy that changes the token alone is no new version.
- Decisions: D1 to D12.
- Files: `apps/web/src/service-worker/`, `apps/web/src/lib/features/offline-app/`, `apps/web/src/lib/app-prefetch.ts`, `apps/web/vite.config.ts`, `apps/web/tests/offline/`, `apps/web/tests/server/no-app-manifest.spec.ts`, `docs/plans/06-data-model.md`; of part 1 `apps/web/src/lib/web-app-manifest.ts`, `apps/web/web-app-icons/`, `scripts/draw-web-app-icons.ts`, `apps/web/playwright.offline.config.ts`, `website/tests/e2e/no-app-manifest.spec.ts`, `.github/workflows/ci.yml`.
- Open questions: none.
