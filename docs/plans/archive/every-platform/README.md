# every-platform Every feature tested on Linux, macOS and Windows (#1603)

The owner wants all features to work on Linux, macOS and Windows before the stable release (2027-01-02). The Rust tests run on all three and the server is built for all three, but the app's browser tests run only in Chromium on Linux. After this task they have passed on all three systems, in Chromium and in the engines of Firefox and Safari, and the server's files have been used and not only built. 1.0.0 waits for this.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue every-platform part N from docs/plans/tasks/every-platform/README.md.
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
| Worktree | `worktrees/every-platform` | 2027-01-02 |
| Branch | `feat/every-platform` from `origin/develop` at `13d14217`; each part pulls it first | 2027-01-02 |
| Commits | `<type>:[#1603] summary` | 2027-01-02 |
| Pull request | #1608 (draft; part 4 marks it ready) | 2027-01-02 |
| CI | every part | 2027-01-02 |
| Issues | #1603; part sub-issues #1604 to #1607 (label `part`) | 2027-01-02 |
| Criteria | DR-08.8, new, written by part 1; the specs that run are the ones that exist, so each names its own criterion (tests name them; the adviser ticks them at the fold) | 2027-01-02 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/every-platform`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/dbtablesketch/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1603] merge develop into feat/every-platform"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/every-platform/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A bug this task finds is mended in it, with a test and a line in `CHANGELOG.md` under `[Unreleased]`. A large one gets an issue, and the adviser decides.
- Never skip a test to make a system pass. A skip needs a reason that is a fact about the system or browser, written beside it.
- `every-engine` (#1596) writes new specs and changes the cores at the same time: leave `ts-core/export`, `dialect-conversion` and the job `sql` to it, and bring develop in often.
- Nothing of this runs on the owner's Mac: no browser, no server, no build.
- Jobs that do not depend on each other run side by side. Cancel a run on a commit that is replaced.
- Push once at the end of a part unless a run on Windows or macOS is what you need to see; those you may wait for. This goes before what the rules above and the part files say about pushing and waiting. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-app-on-windows-and-macos.md` | opus | #1604 | A workflow that runs the app's browser tests on Windows and macOS, and every test there passing |
| 2 | `part-02-firefox-and-safari.md` | opus | #1605 | The app's browser tests in Firefox and in WebKit, the engine of Safari |
| 3 | `part-03-the-server-on-each-system.md` | opus | #1606 | The server's files started and used on Windows, macOS and Linux, and both Docker images |
| 4 | `part-04-held-for-the-release.md` | opus | #1607 | Publish stable refuses a commit whose platform runs have not passed |

## Status

- [x] Plan drafted 2027-01-02.
- [x] Part 1 The app on Windows and macOS (2027-01-02; Platforms 53209968032 on f07fcc66 passed on Windows, two macOS jobs failed and are mended)
- [ ] Part 2 Firefox and Safari (2027-01-02: written and joined with parts 3 and 4; the first run in both browsers is read and its known causes mended; the next run has to show it)
- [ ] Part 3 The server on each system (2027-01-02: written and joined here; the first run of `platforms-server.yml` failed in the docs commands on Windows and in all server tests, mended; the second run shows Ctrl+C and the restore at work on Windows, and found the byte order mark in a new password, the focus lost on the Users page and a time limit too tight for a shared Mac, mended (and a search for tokens in the log that met a file name); the third run shows the new password and the settings file at work on Windows, and found a test of the Users page that pressed a key before the dialog had closed, mended with four that needed a second try on slow machines; the run after it, 53244713030 on ce0bd27af, passed whole, 24 of 24 jobs; open: every check on the head commit of the joined branch)
- [ ] Part 4 Held for the release, and ready (2027-01-02: written and joined here; the times of the runs are left)

## Decisions

- D1 (2027-01-02, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/every-platform`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-02, adviser): also Firefox and Safari's engine, which the owner did not name. Reason: a Mac's own browser is Safari, so a feature that fails there does not work on macOS for many people.
- D3 (2027-01-02, adviser): the last beta does not wait for this task, 1.0.0 does. Reason: the owner asked for it with the stable release.
- D4 (2027-01-02, adviser): a diagram saved from Safari on a server gets its thumbnail too, built in part 2: the server takes PNG beside WebP (SV-06.13, SV-06.14, DM-01.6 reworded and unticked until their tests pass in CI). Reason: the owner wants every feature on every platform before 1.0.0. Part 3 is built meanwhile in another worktree, in a workflow file of its own.

## Handoff

- Done: part 1, but for a run that has passed; part 2 is written, and parts 3 and 4, built on `feat/every-platform-server`, are merged in here with `chore/repository-move` (#1617) and `fix/release-workflow-checks`. `platforms.yml` runs the app's browser tests on Windows and macOS on one build made on Linux, in Edge those of files and of the installed app, and now all in Firefox (Linux, three jobs) and WebKit (macOS, four jobs), with the installed app in both.
- **Platforms 53244199344 on `459f049a6` (2027-01-02):** 17 jobs passed when it was read, two were still open, and one test failed, NV-05.2 (items are disabled until they can run, real) in Firefox 3/3 and WebKit 4/4. So the mends of the two runs below hold. **My first cause, a menu that fades out, was wrong:** NV-05.2 failed again in Firefox 3/3 of Platforms 53251976068 on `672224f5d`. Its trace shows the header of `audit_events` at y 677 to 711 and the click at 692, the first pixel of the status bar. Playwright counts a position from inside the border, which is 3 pixels on a header, and `uncoverFromRightPanel` forgot it: it looked at 689, found the table free and moved nothing. It adds the border now, for every test that clicks a header, and NV-05.2 clicks `users`, which is in full view.
- **Website build was red since Playwright 1.66.1** (runs on `08eeda88b`, `6f09020e1`, `459f049a6` and `672224f5d`, not read until now), in three tests of WS-11.2: Chromium 161 puts the question, a sticky box, a part of a pixel below the window (0.17% of it and less, a third of a pixel), and the tests asked for a ratio of 1. They look at whole pixels now (`usage-question.spec.ts`). **#1608 needs this commit**, since the `website` checks failed on its head commit.
- **The ended jobs of Platforms 53251976068**: NV-05.2 alone failed. Three tests passed on their second try, and no cause was looked for: PR-03.6 with AI-07.3 in Chrome on macOS 1/4, DM-05.3 (over 30 seconds) and DC-01.4 in WebKit 2/4. Firefox 2/3, WebKit 1/4 and 4/4 and macOS app 2/4 were still open and end with the push. CI 53251980956 passed whole. Every other `ratio: 1` in the specs was left: CI ran them all in the new Chromium and they passed.
- **Platforms 53259037554 on `ee1f96ef4`, macOS app 2/4:** DM-12.1 with DM-12.3 (`diagram-lock.spec.ts`, a linked file) failed on both tries, a fault of the test. Its trace: after the reload and the unlock the first read of the file, 13 to 15 ms long, answered null, while the app wrote it and then said "saved now", which it says only once the file is written and its stamp read back. An empty file would have read as an empty text: `readDeviceFile` answered null for every error. The pickers of the tests give files of the browser's private storage, where Chromium's write ends with the new file in the place of the old one, whose data is then deleted (`ObfuscatedFileUtil::CopyOrMoveFile`), so a read begun just before fails. That the error was this one is reasoned, since the helper swallowed it. The helper reads once more now, and says null only for a missing file. The app writes through `createWritable`, which leaves the file as it was until `close`.
- **The same run, Firefox 1/3:** `core-wasm-export-recovery.spec.ts` (an export past the time limit) failed on both tries, after it had passed in Firefox in 53233594759, 53244199344 and 53251976068, with no change of the app's code since the last. A fault of the test: in both traces the export ended and its file came about a second after the click. The page starts the limit when the import worker says that a slice starts and ends it when the worker says that it is idle. The test only set the limit to 1 ms, so a page that is busy for a moment hears both at once, and the timer never runs (reasoned from the code and the traces). Work that hangs never says that it is idle, so the app's 10 seconds hold in Firefox too. `letImportWorkerRunPastItsLimit` now makes the worker itself stand still, there and in the import's test (CR-04.8).
- **Platforms 53259037554 has ended** (1 hour 30 minutes, 17 of 20 test jobs passed; #1608 is merged as 0a97e6519). The third failure, CV-05.3 on the preview in WebKit 1/4, ran past the 30 seconds on both tries. It had taken 27 to 29 seconds in the three runs before, and 23 to 27 on the real canvas. Four times it fitted the view for the tables, zoomed out to 25% and fitted it again for the line. The trace shows all 17 tables of the preview drawn at every zoom, so only the real canvas is zoomed out now, and the look at the line comes first, so one fit does for both. Second tries that passed: PG-19.2 on macOS (the linked file read during the write, mended with it), DM-05.3 in WebKit 2/4 again (over 30 seconds at the Enter in the settings, twice in a row now: look at it next), TH-04.4 on macOS 1/4 (the contrast of a button in the import dialog that was probably still fading) and VH-04.1 on Windows 4/4 (the title was the old name); no cause looked for in the last three.
- **Shaky tests, from the logs of Platforms 53259037554, 53251976068, 53244199344 and Platforms server 53244713030, 53233471448** (each needed a second try; no browser has run the mends):

  | Test | Cause | What was done |
  |---|---|---|
  | NV-10.4 at 360 px, macOS | **the tour noted the area in view before the canvas had heard of its new size, and came back a tenth larger** | app: `editor-tour-stage.ts` keeps the place and zoom, with a unit test |
  | TH-04.4 the import dialog, most likely TM-10.1, macOS | axe looked at a button that was still fading | `waitUntilNothingFades` (`still-page.ts`) in the three shared axe helpers |
  | VH-04.1, Windows | the message of the save before was still there, and the page was left before this one ended | `saveInBrowser` also waits for the save status |
  | DM-12.8 on /draw, Windows | the list was opened before the lock was stored | `expectRenameIsOff` waits for the stored lock |
  | PR-03.6, macOS | Escape before the menu had the focus cleared the selection | `waitForMenuFocus`, in NV-05.2 too |
  | DM-02.3, WebKit | the menu was measured before it had its place | waits for the place |
  | a line drawn on the preview, macOS | measured while the canvas still scrolled (reasoned) | `waitUntilStill` |
  | DM-12.8, a thread on a locked diagram, macOS | the click came before the tool was chosen (reasoned) | waits for the pressed tool |
  | PR-02.3, two, macOS | the app took over 5 seconds to start | waits for the editor as `openOnlineShop` does |
  | MC-08.7, RT-07.7, RT-02.4, macOS, 24 to 26 of 30 seconds | several pages, each loaded to the end, in one test | split in two or three, same checks |

  Mended before, after 53233471448: AC-01.5, RT-01.6, RT-01.8, DM-12.9, SV-10.4, SH-01.5 with SH-03.7.
  **DM-05.2 and DM-05.3 in WebKit 2/4:** in each of the three runs one of them ran 30 seconds. Nothing in the dialog loops, and the same tests take 3 to 8 seconds in a fresh browser. In a used one everything is slow from the first text in the Description on (DM-05.2, then DM-08.3 with 14 in place of 3 seconds) until the failure starts a new browser. Most likely it is spelling: WebKit's page waits for the system's checker (`CheckTextOfParagraph` is synchronous), and that is the dialog's one field that is checked. The tests do not check it in WebKit any more; the app is as it was, and a person's Mac answers at once. Not proven. Run 53269093542, without this mend, had it again and kept the trace of DM-05.3: the page does not hang, the whole browser is slow from the test's first step (0.3 to 0.6 seconds for every look at the page, 2 for a click), though that test types no description. So it comes from the tests before it, and the next run with the mend tells: DM-08.3 has to take about 3 seconds there, not 14. If it does not, give this spec a browser of its own. **Left, cause not known:** DC-01.4 there: the page crashed, once in three runs. RT-06.1 on macOS in 53225731942: the code stood 3 pixels from where it was, and 2 are allowed. TH-04.2 (Tab) and CV-05.2 in WebKit 1/4: their job was cancelled before it printed why. Both platform workflows now keep the trace of a test that passes on its second try.
  **Left, slow on macOS without a limit of their own** (20 to 23 of 30 seconds): SH-05.2 with SH-05.3, MC-08.7 signed in, RT-02.4 typed code, SH-01.5 with SH-03.7, RT-07.6, RT-06.5, RT-01.8 restore, CV-01.4 in WebKit.
- **DC-01.4, a save of 2,000 tables in the open docs, server run 53268008759, Linux 2/3:** one task of 63 ms on both tries, where 50 are allowed; seven results of earlier runs have none. The cause is not known: a trace has no long tasks, and the test did not say when it began. It says so now. The docs do not get their data by the way that 096526564 split: that is for answers with render data, and they get the document as bytes from a short-lived core and parse them in one task. That alone is about 5 ms in V8 on the laptop, too little for 63, so the app was left as it is.
- **SV-06.8 on macOS, server run 53268008759:** the right place was stored. Both traces show `users` at y 125 as it was let go, for 0.1 to 0.2 seconds at 120, then at 125 again and also after the reload; the test read it in between. **The jump is a fault of the app, older than this plan:** a guide (CV-14.3) holds a table off the grid, Svelte Flow ends a drag on its own place on the grid, and the canvas put the table back only when the core had answered. 978d3d66c meant to put it back at once and did nothing: Svelte Flow 2 queues its changes, and its `updateNode` leaves out a place that the node had before them. CI showed it (#1623). The guide's place is now put into the changes before they are applied (`onnodeschange`), so the one on the grid is never written, at the end and also while the pointer crosses a step of the grid under a guide (`canvas-guide-drop.spec.ts`), and SV-06.8 also compares the stored place with the shown one. The drag changes of 1a12b413d and 278eddbe9 have no part in it.
- **Second tries of Platforms 53269093542** whose reason is known now: TH-04.2 (Tab), in Firefox 1/3 and before in WebKit 1/4, **a fault of the app**: pressed while the view glides, Tab gave the focus to a table that was drawn and about to go out of view; the canvas took it away with the focus, and drew it again without (seen in the trace). `canvas-keyboard.ts` gives it back, with a unit test. CV-05.2 in WebKit 1/4, twice: the point on the line was read while the view still moved; the test waits. PG-07.2 on Windows: the code editor took over 5 seconds to come, once; left.
- **Release descriptions (2027-01-02):** #1621 failed in the `pr` check, since the changelog names two AI services. The release pull request's description alone now says "a hosted AI service" for them, and `release.ts release-description`, which the dry run runs too, refuses a title or description that `pr-check.ts` would refuse. `pr-check.ts`, the changelog and the published notes are as they were. Prepare release itself has not run with it. It works for a release once this branch is in `develop`; #1621 was not touched.
- **Merged in:** `feat/every-platform-server` (ce0bd27af) and `develop` with every engine (#1602, a30a4ef96).
- **Next in part 2:** everything of Platforms 53217619085 (on `7c5e70c3e`) that has a known cause is mended and pushed. `chore/repository-move` (8dcd2a9b8) and `feat/every-platform-server` (c0893c847) are merged in. **No browser has run any of it.** The run has ended; its other runs on that commit (CI 53217624206, Docker 53217624164, Release 53217624205, Website 53217624142) were not read here.
- **Causes of Platforms 53217619085.** "App" is a fault a person meets, "Test" is one of the test or of Playwright's browser.

  | Where | Tests | Cause | Whose | What was done |
  |---|---|---|---|---|
  | Firefox 2/3, 3/3, installed app | about 485 | Playwright's Firefox has a file picker that cancels at once (`FilePickerOverride` in its source), so the app hears `cancel` before the test gives the file, and rightly opens nothing. Firefox itself cancels only when the person does | Test | `withoutFileSystemAccess` stops the false `cancel` in Firefox |
  | Firefox 2/3, 3/3 | about 95 | Page crashed: a fault of Firefox 159 (Mozilla 2090055), when axe and a role locator both read `aria-labelledby`; the same pages crash on both tries, so neither memory nor the machine | Test | Playwright 1.65.1 to 1.66.1 (Firefox 162), whose maker says it is fixed there; it changes Chromium and WebKit in every job too |
  | Firefox 2/3, 3/3 | 3 | Firefox leaves the text out of a paste event that a test makes | Test | `paste-steps.ts` |
  | Firefox 3/3 | 1 | two quick drags of the left panel's edge count as a double click, which resets it | Test | waits between them |
  | Firefox, WebKit | 7 | no place on the device to save in (PG-09.2) | Test | other places expected, or skipped with the reason |
  | Firefox, installed app | 1 | **a worker there has no `self.serviceWorker`, the error was swallowed, and the files of old versions were never deleted** (PG-18.3) | App | `own-worker.ts`, with unit tests |
  | Firefox, installed app | 3 | the browser's cache was not emptied; no answer for a page that goes on at once | Test | requests go past the cache; waits for the answer itself |
  | WebKit, all | about 40 | Safari's Tab goes to text fields alone, and Option+Tab to every control; a clicked button gets no focus | Test, App | `pressTab`. **The app let Option+Tab pass its own Tab order of tables, regions, badges and the tour**: mended |
  | WebKit, all | about 20 | tables behind the Issues panel at 100%: Playwright's click does not scroll there | Test | `uncoverFromRightPanel`, or the view is fitted first |
  | WebKit 1/4 | 7 | mouse events have whole pixels there; one pixel of the minimap is ten units (CV-04.2, RL-04.3, RL-12.2) | Test | whole pixels, and the point they are at |
  | WebKit 1/4, 4/4 | 3 | WebKit writes `translate(5px)` for a y of 0 | Test | the helpers read both |
  | WebKit 1/4 | 2 | **a click on the mark of folded code opened nothing** (CM-06.3): most likely the line is drawn anew at the press, and no click follows | App | `folded-code-mark.ts` opens at the press |
  | WebKit 1/4 | 2 | Backspace on a group's header goes a page back in Playwright's WebKit, which Safari does not (GR-05.1) | Test | the real canvas prevents it all the same |
  | WebKit 3/4 | 4 | **a text written while presenting was drawn a line too high, and presses missed it** (CV-20.5, CV-20.12): WebKit reads the baseline of the `tspan` alone | App | `drawn-strokes.svelte` |
  | WebKit 1/4 | 4 | CV-05.3 looks at every table over and over, seconds each; the preview scrolls by whole pixels (SE-01.4); it leaves the focus in the code after a press on a table (CM-04.7) | Test | one look; diagram units; focus given |
  | Chrome, Windows and macOS | 3 jobs | the new test of Safari's pinch expected twice the size, but the preview opens at 45% (CV-01.2); in WebKit too | Test | reckoned from the zoom |
  | Chrome and Edge, every browser | 6 jobs | PG-11.4 and DM-12.3 | both | came mended with `chore/repository-move` |
  | Chrome, macOS | 6 | steps quicker than a menu's focus (CO-02.1), a view (CV-25.3, NV-10.4, SE-10.1), a drag (RL-12.4) or a fading menu (TM-03.4) | Test | each waits, or reads diagram units |

- **Then mended too, by reading (2027-01-02), from the same run:**

  | Where | Cause | Whose | What was done |
  |---|---|---|---|
  | TH-04.2, Tab, macOS Chrome | **Tab to a table's comment icon was left to the browser**, which went past it in a card drawn a moment ago, in the glide: the second try ended on the toolbar's Table button | App | `canvas-table-keys.ts` focuses the icon itself, with unit tests |
  | CV-16.2, macOS Chrome | **an answer of the core in the middle of the drawing, with 150 tables or fewer left, took the note away** | App | `canvas-view.svelte` keeps to the batches while the note is there |
  | AI-10.5, WebKit | the test fills in one word of 200,000 characters; the one of 10 MB in lines takes 5 seconds there | Test | the same 100,000 levels, in lines |
  | VH-01.2, export.wasm loading | in Safari a clicked button has no focus to keep or to come back to | Test | pressed by key |
  | SH-01.5, PG-07.5, SH-03.2, VH-05.4 | Playwright's WebKit goes a page back at Backspace; VH-05.4 showed "Save changes before leaving?" | Test | `idleBackspace` |
  | PG-08.8 | most likely WebKit makes `navigator.storage` anew and loses the stand-in | Test | the stand-in is on the class |
  | EX-13.3 | WebKit writes an `eXIf` chunk of its own into every PNG | Test | compared with an empty picture's; the search for hidden words is as it was |
  | PF-01.3, SV-10.6 | Tab again | Test | `pressTab` |
  | `editor-design-preview`, three | whole pixels of the preview's scrolling; the focus in a line's popup | Test | a pixel or two of room; focus taken away first |
  | SV-10.1, second try passed | the list had gone on to its end already | Test | any number above the first 50 |

- **Firefox 1/3 ran no test at all:** its step that installs the browser hung for the whole hour (half a minute in the other jobs). So there is nothing to compare with the causes, and its third of the specs (up to `diagram-links`) has **never run in Firefox**. That step stops after 10 minutes now, in `platforms.yml` and `platforms-server.yml`, so `gh run rerun --failed` comes sooner. 3/3 came to its limit of 60 minutes with about 290 failures, each tried twice.
- **Platforms 53231166844 on `08eeda88b` ran no test:** `change-review.spec.ts` still imported `reviewOutcome`, which the server branch had taken out of `change-review-pages.ts`; it is back there. Every spec and Playwright config of the app and the website was then bundled (`~/prefetch/dbtablesketch/every-platform/check-imports.sh <worktree>`, seconds, no browser): no other export is missing. Run it after every merge of a branch that changes test helpers, since no type check runs before CI.
- **Causes of Platforms 53233594759** (on `6f09020e1`, the first run in which every job ran its tests). Mended; Platforms 53244199344 ran the mends:

  | Where | Tests | Cause | Whose | What was done |
  |---|---|---|---|---|
  | every system | RL-12.2 | **the real canvas snapped the pointer and then the line, so a handle or a bend ended up to a step and more from the pointer**; whole pixels in the test showed it | App | `relationship-edge.svelte` snaps once |
  | every system | RL-12.2, a segment | **a handle let go beside its line was a click on the empty canvas, which deselected the line**; the preview keeps it | App | `canvas-ui/drag-end-click.ts`, shared with the pins; the test lets go far beside the line |
  | Chrome, also in CI on Linux | AI-10.5, above 10 MB | **Chromium 161 (Playwright 1.66.1) stands still for over a minute with 10 MB in a text field**; 159 took seconds, Firefox still does | App | a text over the limit is refused as it comes in, and the field keeps what it had |
  | every system | SE-10.1 | the mend before read the minimap, which the test hides | Test | measured from a table that stays |
  | Firefox 1/3 | CR-04.7 | **Firefox says `InternalError: too much recursion` for a full stack, no `RangeError`**, so the message was the raw one | App | `import-module-host.ts`, with a unit test |
  | Firefox 1/3 | RL-12.2, RL-12.3 on the preview | **a drag from a line's handle selected the page on its way, and Firefox takes the next press on a selected handle for a drag of it**: reasoned from which handles failed, not seen | App | `select-none` on the handles, which looks the same |
  | Firefox 3/3 | TM-05.6 | **red on red was 4.29 to 1 under the pointer in a dialog's footer**, and 4.5 is needed | App | the red button's hover is 15% in place of 20% (`packages/ui`), 4.69 to 1; the preview uses the same button. `button-hover-contrast.spec.ts` tests it |
  | Firefox, all, WebKit 2/4, 4/4 | 29, clicks on a row or header | Firefox: the real canvas is scrolled back before Playwright's click lands. WebKit: the table is under the minimap, below the window, or its header's start under the left panel | Test | `uncoverFromRightPanel` works in Firefox too, and for whatever covers the table |
  | WebKit 4/4 | AI-10.5, 100,000 levels | WebKit takes over 90 seconds for 200,000 brackets in a text field, in lines too | Test | 1,000 levels there (the limit is 64); the unit test reads all 100,000 |
  | Firefox 1/3, 3/3 | CM-01.2, CM-01.6, NV-01.1, CO-13.3 | Playwright's Firefox reports a mouse outside the window at another place | Test | `withinWindow` |
  | Firefox 1/3, WebKit 1/4 | RL-04.3, CV-05.2 | a point with a fraction is cut to the pixel before, a table's | Test | `exposedLinePoint` answers whole pixels |
  | Firefox 1/3 | CR-02.4 | the helper most likely crashed the import worker: both start from a Blob URL | Test | the core is found by its name |
  | WebKit 3/4 | TH-04.1 | the ring of a template is drawn by its card, and the test looked at the button alone | Test | looks at the card too |
  | WebKit 1/4 | TH-04.4, compare mode | eight looks with axe in 30 seconds (14 to 21 elsewhere) | Test | two tests |
  | Firefox 2/3 | DM-12.4 | **Ctrl/Cmd+Z right after the command palette closed was lost**: its text field keeps the focus while it fades out, and counted as typing | App | `isTypingKey` in `commands/shortcuts.ts`, with a unit test. The design preview still loses it |
  | Firefox 1/3, 2/3 | PG-10.2, DM-12.3, EX-07.1, EX-11.2 | Firefox opens a downloaded WebP in a tab, which is its default for that kind of file, and Playwright hears of no download | Test | a setting of the browser: it saves every file |
  | macOS 4/4 | SE-05.4 | the arrow key came before the menu had the focus | Test | `waitForMenuFocus` |

- All jobs of that run have ended. CI 53233599525 on the same commit failed in app 1/6 and 6/6 alone, with the same causes (RL-12.2, SE-10.1, AI-10.5). DM-05.2 in WebKit needed a second try: slow, no cause looked for. WebKit took 32 to 47 minutes a job and Firefox 33 to 40, below the limit of 60.
- **Only a run can tell:** whether NV-05.2 passes in Firefox and WebKit, and WS-11.2 on the website.
- **For the adviser, left as it is:** after a click in a line's popup Ctrl/Cmd+Z does nothing until Escape, since the popup is a dialog and its keys are its own. In Chrome that is so for every button that stays, in Safari also after Tidy line. The design preview does the same, so changing it needs the owner. An answer pasted into Take to your AI with hundreds of thousands of brackets, or as one such word, may hold Safari up; 10 MB of words in lines does not.
- macos app 4/4 of it (job 164779245282): one test failed on both tries, a fault of the app (SE-04.2): an arrow key right after a drop started from where the table was before the drag, so the drag was lost. `table-actions.svelte.ts` now remembers where every move on its way puts a table or note, not nudges alone; a unit test has it. `sharing-shared-view` needed a second try: it pressed Shift+1 before the canvas knew the window's new size, and presses again now. windows edge passed with no second try.
- macos app 1/4 of it (job 164779245237), read from its traces: one test failed, four needed a second try. `canvas-keyboard` (TH-04.2, the arrows) measured a table while the view still glided to it: it waits now. `canvas-behavior` (TB-14.1, SE-10.1, both on the preview) clicked a table while the closing panel still moved it, and Playwright's second try of a click scrolls the preview's view to its corner: `uncoverLowerRightTables` waits now. `code-mode-side` (CM-01.6) was a fault of the app: the divider went on from a measured width that came a frame late, so quick or held arrow keys lost steps; `code-split.svelte` counts the width now. Not explained: `canvas-keyboard` (TH-04.2, Tab) where one Tab from `audit_events` to its comment icon, pressed in the glide, left the focus on the table; the second try passed. Look again if it comes back.
- Read of 53209968032 so far: windows app 4/4 and the installed app on both systems passed. Two tests needed a second try. `saving-linked-folder-preview` showed a fault of the app: a Ctrl/Cmd shortcut was lost while a closed dialog faded out. Mended with `adfe7b29` of every-engine, cherry-picked, and here for closing menus too, which keep the focus for the same 100 ms (`isKeyOfMenuOrDialog` in `commands/shortcuts.ts`); the tests wait for neither. When every-engine comes in through develop, keep this branch's wider version of that function and one of the two equal changelog lines. Still so: Ctrl/Cmd+V on the canvas in those 100 ms is lost, since `handlePaste` in `diagram-editor.svelte` asks `isInMenuOrDialog`. `take-it-back` (PG-18.8) in Edge still found the old worker 20 seconds after the first start, and took 9.5 seconds in all the second time: the cause is not known and nothing was changed; look again if it comes back.
- Part 2, faults of the app found by reading, mended, each with a line in `CHANGELOG.md`:
  - Safari: a trackpad pinch zoomed the page and not the canvas. The design preview took Safari's gesture events, the real canvas did not (CV-01.2, `canvas-view.svelte`, `canvas-safari-pinch.spec.ts` on both).
  - Safari takes a copy only when the write begins within the key press or click. Copy on the canvas and Copy DBML link waited for the core first; they begin at once now and get the text later (`write-later-texts.ts`).
- Part 2, what a browser cannot do: the specs of WebMCP are left out of both (`apps/web/tests/other-browsers.ts`); single tests skip themselves with the reason (`e2e/browser-abilities.ts`: linked files, files for the installed app, long tasks; the phone in Firefox; installing and the app's own window). Safari writes no WebP: the tests expect the app's message, and `export.md` says it. `large-diagrams.md` says that both offer no installing here.
- Part 2, D4: Safari's thumbnails are built. The server takes PNG beside WebP and looks at the first bytes (`features/diagrams/thumbnail_format.rs`). The stored bytes alone say the format, so there is no new column and no migration, backups and restores stay as they are, and a stored image that does not begin as a PNG is answered as WebP, as all old ones. The editor sends WebP where the browser writes it, else PNG at 1, 0.75, 0.5 and 0.25 of the size until it fits (`thumbnails/thumbnail-format.ts`). SV-06.13, SV-06.14 and DM-01.6 are reworded and unticked. The OpenAPI document is of `/v1` alone, which has no thumbnails.
- For the adviser, other places that need WebP from the browser: only the image export. WebP is chosen first there (EX-07.1), so Safari's first click on Download answers with the message to pick PNG or JPG. Choosing PNG first in such a browser would change EX-07.1, so it is left. Share images are PNG and profile photos JPEG.
- Not proven yet: no run has passed on both systems, and no CI run on Linux has come to its end for this part (they were cancelled or replaced). Best so far, run 53198436331: every job on Windows passed, Edge and the installed app too; on macOS the installed app and app 3/4 passed, app 1/4 failed for the redo alone, 2/4 and 4/4 were cancelled (in run 53190824446 4/4 passed, and 2/4 failed in three tests that wait now).
- Faults of the app, mended, each with a line in `CHANGELOG.md`:
  - Windows: copied tables were not known again when pasted with Ctrl+V, since the clipboard there ends lines with `\r\n` (SE-03.3, `clipboard-actions.svelte.test.ts`).
  - Mac: the top bar was 6 px too wide at 768 px, since the system's font is wider (AI-10.8, `menu-bar.svelte`, which the design preview uses too: its menus stand a little closer below 1024 px).
  - Every system: a redo pressed while the undo before it was on its way was dropped (CV-12.1). Undos and redos wait for each other now (SE-04.1, `core-session.svelte.test.ts`). The first version left Undo on in the Edit menu after the last step; `f07fcc66` mends that, and `take-to-ai-answer.spec.ts` has to show it.
- Habits of the tests, mended: the clipboard's line ends (`clipboard-steps.ts`), no `unzip` on Windows (`zip-steps.ts`), a browser profile with a path over 260 characters, requests of Edge's own pages, `Shift+` where a Mac shows its sign, the key End, arrow keys on a closed selector, and steps too quick for a menu's focus, a drop or a moving view (`waitForMenuFocus`; `waitUntilStill` wants three equal readings).
- Known: outside Linux the browser says its own system (`desktop-chrome.ts`) and CI runs one browser at a time, since all share the system's clipboard. Macs are slow and scarce: two to nine tests needed a second try in a whole run.
- For the adviser: in the design preview, Export right after typing in the code misses what was typed (CM-10.1); the real editor does not, and the preview was not changed.
- Checked on the laptop after the causes were mended: prettier and eslint on every changed file, all unit tests of `src/lib/features`, `src/lib/commands` and `scripts/ci`, and `acceptance.ts`. Not run: svelte-check, every browser test, every build, cargo. The Rust of the thumbnails was read twice and nothing was found.
- **Part 3**: `platforms-server.yml` builds the five files as release.yml does, runs the commands of `binaries.md` with each on its own system (`scripts/ci/binaries-page.ts`), runs the server's specs against the file on Linux, Windows and macOS on ARM, and tests the ARM image with the docs' way from a file to Docker (`file-to-docker.ts`). **Run 53244713030 on `ce0bd27af` (2027-01-02) passed whole, 24 of 24 jobs, in 1 hour 24 minutes**, waiting for machines included: the five files 6 to 19 minutes each, the docs' commands 1 to 2, the server's tests on Linux 15 to 25, on Windows 8 to 19 and on macOS 11 to 24, the ARM image 14. That commit is merged in here. It starts on a push to `main`, and by hand once it is on `develop`, so the joined code (with part 2 and #1602) has had no run of it. Not testable before a release: `gh attestation verify`, and what macOS asks about a file from a browser.
- **Part 4**: Publish stable refuses a commit on which CI, Platforms and Platforms server have not all passed, and says for each what to do (DR-08.10). It starts when any of the three ends on `main`, so a release is refused twice, in red, before the last one ends. `--failed` works for a day, as long as the built app is kept.
- **Part 4, left before the merge**: (both branch triggers are out, since the workflows are on `develop` and can be started by hand) check Systems and browsers in `docs/wiki/index.md` against what the runs show; put the measured time in `08-releases.md` in place of the estimate marked (verify); write the pull request's description, by system and browser.
- Counts: DM-01 and SV-06 are In progress again, since D4 unticked DM-01.6, SV-06.13 and SV-06.14: 316 / 340 features, 1460 / 1469 criteria. After the fold both go back to Accepted. The pull request's text is written in `~/prefetch/dbtablesketch/every-platform/pull-request.md`, with the places marked that wait for a run.
- Releases (adviser, 2027-01-02): 0.1.0-beta.5 goes out now without #1608, then 1.0.0-beta.1 with it.
- Left: the runs on `672224f5d` (Platforms 53251976068, CI 53251980956), then what part 4 has left.
- Decisions: D1 to D4.
- Files: `.github/workflows/platforms.yml`, `scripts/ci/platform-report.ts`, `scripts/ci/platforms-workflow.test.ts`, `apps/web/tests/desktop-chrome.ts`, `apps/web/tests/e2e/clipboard-steps.ts`, `apps/web/tests/e2e/zip-steps.ts`; `apps/web/tests/other-browsers.ts`, `apps/web/tests/e2e/browser-abilities.ts`; DR-08.8 in the acceptance files, unticked, with Firefox and WebKit added to it.
- Open questions: none.
