# stable-release What the first stable release needs (#1270)

Task A12 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), the last one of milestone 1.0.0. After it the adviser cuts the last beta, accepts the features and runs Prepare release with `stable`.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue stable-release part N from docs/plans/tasks/stable-release/README.md.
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
| Worktree | `worktrees/stable-release` | 2027-01-01 |
| Branch | `feat/stable-release` from `origin/develop` at `f90ff476`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1270] summary` | 2027-01-01 |
| Pull request | #1555 (draft; part 7 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | #1270 (DR-08) and #281 (WS-03); part sub-issues #1548 to #1554 (label `part`) | 2027-01-01 |
| Criteria | DR-08.4 to DR-08.6 and WS-03.4 (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/stable-release`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1270] merge develop into feat/stable-release"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/stable-release/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Parts 1 to 3 run beside `merge-changes` (#1528), `offline-app` (#1542) and `guided-tour` (#1547): they change builds, workflows, release scripts and tests, and no feature. Those branches change `ci.yml`, `vite.config.ts` and the Playwright configs too: keep changes there small, and never change what they brought. Parts 4 to 7 write about the finished app: before part 4 the adviser merges the branches of those features in. The task merges last.
- CI has a long queue: a part commits as it goes and pushes once at its end, and not while a run on this branch is open that somebody still has to read: then it leaves the push to the adviser and says so in Handoff. Part 2 is the exception, since only CI has Windows and macOS: it may start the jobs it needs by themselves. This goes before the rule above about pushing after every commit.
- No part publishes, tags or promotes anything: every run of a release workflow is a dry run.
- The design preview stays in the repository and in `bun run dev`; nobody deletes it (AGENTS.md).
- A failure on Windows or macOS is mended in the code, never by leaving a test out there, unless what it tests does not exist on that system: then the reason stands beside it.
- In parts 4 to 7 something wrong in the app goes into Handoff as a finding, not into the code.
- The names of files and functions below are those of 2026-12-31, before most of the other tasks of 1.0.0: look for them again before using them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-no-design-preview.md` | opus | #1548 | Every published build without the preview (DR-08.6) |
| 2 | `part-02-windows-and-macos.md` | opus | #1549 | The Rust tests pass on both, and the five files are built and tested in a dry run (the ground of DR-08.5) |
| 3 | `part-03-the-release-refuses.md` | opus | #1550 | Prepare release and Publish stable stop when something is missing (DR-08.4, DR-08.5) |
| 4 | `part-04-a-place-in-the-docs-for-each-feature.md` | opus | #1551 | The list of features and pages with its test, and the gaps (WS-03.4's test) |
| 5 | `part-05-docs-of-the-editor.md` | opus | #1552 | The pages about drawing, code, files, import and export, up to date |
| 6 | `part-06-docs-of-the-server.md` | opus | #1553 | The pages about hosting, accounts, teams, live work and discussions, up to date |
| 7 | `part-07-docs-for-ai-and-ready.md` | opus | #1554 | The pages about the assistant, proposals, the API and MCP, the README, and the pull request ready (WS-03.4) |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 No design preview in what is published (2027-01-01; CI on its commit still open)
- [x] Part 2 Windows and macOS again (2027-01-01; written; the runs on Windows and macOS are still open, so none of its Done when is shown yet)
- [x] Part 3 The release refuses (2027-01-01; written and only committed; CI on its commit has not run)
- [x] Part 4 A place in the docs for each feature (2027-01-01; written and only committed; CI on its commits has not run)
- [x] Part 5 Docs of the editor (2027-01-01; written and only committed; CI on its commits has not run)
- [x] Part 6 Docs of the server (2027-01-01; written and only committed; CI on its commits has not run, the backup page's commands among it)
- [ ] Part 7 Docs for AI, the whole, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/stable-release`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): a build has the design preview only when `PUBLIC_DESIGN_PREVIEW` is `true`; without the setting it has none, whatever its channel. `bun run dev` has it always. Reason: today every build but a stable one has it, so a build that nobody thought of would publish it.
- D3 (2027-01-01, adviser): CI's own test builds set it to `true` where their tests open the preview, and at least one e2e run of each mode is on a build as it is published. Reason: the parity tests need the preview, while the tests of what people get must not depend on it.
- D4 (2027-01-01, adviser): whether the Rust tests ran on macOS and Windows is read from the jobs of the CI run on that commit, with the runner they had, not from their names. Reason: the jobs `rust (macos-latest)` and `rust (windows-latest)` pass on Ubuntu as well, saying that there was nothing to do.
- D5 (2027-01-01, adviser): the list of the docs is a file in the repository, `docs/wiki-coverage.json`, with one entry for each feature: a page with a heading, or why a user needs none. Reason: WS-03.4 asks for a test from a list, and a person can read it.
- D6 (2027-01-01, adviser): the docs are written after the list, by its gaps, in three parts. If the gaps are more than three sessions can hold, the adviser adds a part.
- D7 (2027-01-01, adviser): parts 1 to 3 are built before the other features of 1.0.0 have merged. Reason: most of the time goes into waiting for CI, and the owner wants it used for building (2027-01-01); what fails on Windows and macOS is also best known early.
- D8 (2027-01-01, part 1): the browser tests of the app without the preview are in `website/tests/e2e/` (the site's own `/app/` and `/next/app/`) and `apps/web/tests/docker/` (the built image), in place of `no-design-preview.spec.ts` in `apps/web/tests/e2e/` and beside the server's tests. Reason: those two suites already run on what the workflows build, so CI makes no build for the check; the e2e and server e2e jobs keep one build each, with the preview.
- D9 (2027-01-01, part 1): a stable build has no preview even with `PUBLIC_DESIGN_PREVIEW=true`, as before. Reason: D2 says when a build may have it, and no test needs a stable one.
- D10 (2027-01-01, part 3): `main` becomes the default branch after Publish stable, not before it as the part file had it. Reason: `scripts/ci/repo-settings.ts` holds CI to `develop` as the default branch (DR-01.1), so the CI run on `main` that Publish stable waits for would fail; `08-releases.md` had this order already.
- D11 (2027-01-01, part 3): a stable without all its files is refused twice, by the plan of `release.yml` before any build and by the manifest command, which was there and now names every missing archive. No step of its own. Reason: a rebuild of an older tag runs that tag's scripts, which would not know a new command.
- D12 (2027-01-01, part 4): in `docs/wiki-coverage.json` a page's title may stand as the heading, for what the text above the first heading describes; a feature that is described in part only is `missing`, with the pages it belongs on; a feature with the status Not started may have an entry and needs none. Reason: several features are told in a page's first lines, and the guided tour, the installed app and merging are built on this branch while their status is still Not started.
- D13 (2027-01-01, part 6): the commands of the docs have the tag `latest`, and the Docker page says to write `beta` before 1.0.0 is out. `scripts/ci/backup-page.ts` pulls `latest` and runs the commands with `beta` only when the registry has no such tag. Reason: the docs of 1.0.0 are built from its tag, so they must have `latest` before the release; the sentence is right on both days.

## Handoff

- Part 7, under way: the log test that failed on Windows and macOS runs alone now (`proposals_log.rs`), and so do the two others with the same race (`invitation_mail_secrets.rs`, `request_log.rs`). A line that a thread without a subscriber reaches first, while only one subscriber is registered, was turned off for the whole process (read in `tracing-core` 0.1.37, `callsite.rs`). None of it was compiled on the laptop.
- Part 7, under way: the docs are written (`docs/wiki-coverage.json`: 308 described, 28 need none, 0 missing, and the test allows none any more), the README and the changelog too. Part 2's condition and `desktop-tests.yml` are taken out. The last run on both systems is 53119343658, on `ff57a001`. Left: that run, CI, the description.
- Part 7: `website build` failed on `e5eca147` in WS-07.9, since `binaries.md` linked to the Download page: mended, the page names it without a link.
- Part 7: `offline app` failed there too, since its Vite config spread the app's, which is a function since part 1: mended. The macOS run 53119343658 failed in two tests. The warning about a full mail queue has the same race, since a stopped queue logs it as well: it is in `email_queue_full.rs` now. `a_server_killed_during_a_run_of_batches_has_every_confirmed_one_once` (RT-04.8) waited 30 seconds for a frame, seen once: run 53122853527 repeats it 25 times on macOS, and 53122849428 runs all tests on both systems, both on `d0fcdc36`.
- Part 7: of those 25 runs 10 failed, always waiting for the end of the killed server's connection. A small crate without our code does the same on a Mac: while data of the client was still on its way, macOS tells the reset only when it sends it again. The test stops after 2 seconds of silence now (`next_frame_of_a_killed_server`), since the server is known to be gone.
- Part 7: `feat/guided-tour` at `bbff2f4e` is merged in, with the budget of `dbml.wasm` and the mend of VH-03.2, which both failed here.
- Part 7: all tests passed on Windows (53122849428, windows-2025), and on macOS (macos-26-arm64) all but `mc_06_3_no_deep_argument_ends_the_process`: a body that is refused for its size is not read to the end, and macOS can then throw the answer away. Sending again did not help (10 of 10 lost, run 53135258866), so the test reads the answer while it sends, as HTTP clients do: 200 of 200 whole answers on a Mac against a small server that closes the same way, 0 of 200 before. The mend of the killed server passed 25 of 25 runs on macOS (53127730983).
- Part 7: `feat/guided-tour` at `d177c526` is merged in, with the mends of PG-19.9 and of the tour's tests, which failed here on `b701f88c` (adviser, 18:00).
- Done: part 6, committed and not pushed, since run 53106711026 is still open.
  - New page `self-hosting/binaries.md` (in `meta.json` after Docker), with the five files and what to do on a Mac. New sections: Follow somebody and When somebody locks the diagram (`live-editing.md`), A locked diagram (`access.md`), Threads on the canvas with four parts (`discussions.md`, whose title is now Discussions and threads), Your own AI key (`accounts-and-settings.md`), People's own keys (`self-hosting/assistant.md`), From a beta to 1.0.0 (`backup-and-upgrade.md`). Smaller: the audit log and the secret key name people's own AI keys, resetting a password without Docker, `SECURITY.md`.
  - The list: **305 described, 28 need no docs, 3 missing**, all of part 7: DM-12 (`proposals.md` alone), AI-13 (`ai-and-programs/assistant.md` alone), WS-04 (`index.md`).
  - The tag (D13): `latest` in `docker.md`, `database.md`, `configuration.md` and `backup-and-upgrade.md`. **Still `beta`, for part 7**: `getting-started.md` and the repository's `README.md`. Between the merge and the release a person who copies a command without reading the sentence below it gets an error from Docker.
  - Changed with it: `backup-page.ts` with two new tests, and the Compose test in `download-commands.test.ts`, which now compares with the image of a stable release.
  - Mended from part 5: the row for `C` in `keyboard-shortcuts.md` is now called Thread, as the app says it, and `keyboard-shortcuts-page.test.ts` asks the app for the Thread tool too. It would have failed in CI.
  - How it was compared: the words with `apps/web/src/lib/i18n/` and the presence, thread and account code, the settings with `config.rs`. Every variable is in `configuration.md` with its default, which its test confirms. `teams.md`, the three pages of `sharing/`, `https-and-proxy.md`, `users.md` and `single-sign-on.md` were read and not changed. The app was not opened in a browser.
  - Ran on the laptop and passed: the unit tests of the backup page, the list, the docs file, `website/lib/docs`, `website/lib/download` and the docs search with its ten answers, eslint on the changed tests and script, and a check of all 502 relative links and anchors in `docs/wiki/`. Not run: **the backup page's commands themselves** (job `docker image`, with the fallback to `beta`, which needs Docker), svelte-check, the size budget of the docs file, the website's build and link check, all the rest of CI.
- Done: part 5, committed and not pushed.
  - Every gap of the editor is closed: new sections Take the tour (`getting-started.md`), Search these docs and Draw together (`canvas.md`), Lock a diagram (`saving.md`), HTML file and The diagram in an image (`export.md`), Import and DBML files (`code-mode.md`), Install the app and A new version (`large-diagrams.md`). Rewritten: When the file changed on disk, Use a folder that syncs, Work offline. No new page, and no heading changed its name.
  - Found while comparing with the app's texts and mended: Import's upload takes images and HTML files and its help has Prisma (`import.md`), Open a diagram takes both files, `C` in `keyboard-shortcuts.md`, and the versions of the file format (`file-format.md`: 0.1.0-beta.2 to 0.1.0-beta.4 wrote version 8).
  - The list: **299 described, 28 need no docs, 9 missing**, all nine of parts 6 and 7. DM-12 and RT-09 are still `missing` with only what parts 6 and 7 have to write; the editor's half is there to link to (`saving.md#lock-a-diagram`, `canvas.md#draw-together`).
  - How it was compared: the words of buttons, menus, shortcuts and dialogs with `apps/web/src/lib/i18n/` and the code of merging, locking, installing, the tour and the export dialog. The pages were all read once, but the app was not opened in a browser. `index.md` was read and not changed: what is wrong there is part 7's.
  - Examples: a new test, `apps/web/src/lib/core/user-docs-sql-and-json-examples.test.ts`, has the real core read the SQL of Getting started, the `#ddl=` link, the formatter's example and the list of changes of `links-and-tools.md`, and the whole file of `file-format.md`; `user-docs-dbml-examples.test.ts` does the same for DBML. Both pass on the laptop, with WebAssembly modules built in the worktree `merge-changes` (copied for the run and taken away again). The JSON of `api-tokens.md` and `connect-an-agent.md` is part 7's and was not read by anything.
  - Also passing on the laptop: `find-docs.test.ts` with its ten answers unchanged, the test of the list, eslint on the new test, and a check of every relative link and anchor in `docs/wiki/`. Not run: svelte-check, the size budget of the docs file, the website's build and its link check, all the rest of CI.
  - Only with the release: nothing on the editor's pages.
- Done: part 4, committed and not pushed (see the open runs below).
  - `feat/merge-changes` (`159b1199`) and `feat/guided-tour` with the offline app (`1bc9e397`) are merged in. Conflicts were in `app.d.ts` and `vite.config.ts` alone: both sides kept, the preview by part 1's setting. `develop` has nothing that is not here.
  - `docs/wiki-coverage.json` has all 336 features that were not dropped: **292 described, 28 need no docs, 16 missing (when part 4 ended)**. `bun scripts/wiki-coverage.ts` prints the numbers, what is missing and every problem. `scripts/wiki-coverage.test.ts` names WS-03.4 and runs in the `acceptance` job, with every pull request.
  - Ten entries picked at random were read again beside their section: all ten fit. The list was made from the criteria, most of them cut to about 200 characters, and the pages' text; the app itself was not opened, so a page can still be wrong in a detail that no entry shows.
  - Ran on the laptop: the unit tests of both settings, of the offline app, of the workflows and of the list, and eslint on the new files. Not run: svelte-check, the app builds and all the rest of CI, for the merges too.
- **How parts 5 to 7 use the list**: write the page, then replace `missing` by `page` and `heading` in the same commit, and change an entry whose heading gets another name. The last part sets `allowsMissing` to `false` in the first test of `scripts/wiki-coverage.test.ts` and takes the comment above it away.
- **The gaps.** The text of each is in the list; a feature on pages of two parts is done once both have written theirs.
  - Part 7 (AI and the whole): AI-13 (`ai-and-programs/assistant.md`), DM-12 for proposals (`proposals.md`), WS-04 (`index.md`).
- **Pages that are wrong by now:**
  - Part 7: `index.md`, Still in development, and its comparison of Browser and Self-Hosted; `getting-started.md`, the tag `beta`; `api-tokens.md`, Every request ("Until version 1.0.0, a new beta can change the API").
  - What is true only once 1.0.0 is out (the tag `latest`, the stable site, the server files) goes live with the merge into `develop`, before the release: the part that writes it words it so that it is right on both days, or names it here for the adviser.
- Done: part 3.
  - DR-08.4: `findUnfinishedFeatures` in `release-decisions.ts`, the command `release.ts finished-features`, and its step in Prepare release, for `stable` alone, in a dry run too and before the look at CI.
  - DR-08.5: `findUntestedSystems`, the command `release.ts tested-systems [ci-run-id]`, and its step in Publish stable before anything is published, in a dry run too (the job has `actions: read` now). It reads the runner's label and the last attempt of each job. `serverFilesProblem` in `release-assets.ts` stops a stable whose run leaves a target out. In `ci.yml` the desktop jobs test on `main` whatever changed. `release.yml` keeps the built app for seven days in a release (one before), so a build can run again once a Mac is free.
  - `08-releases.md`: The way of a stable release, with what to do after which failure.
  - Ran on the laptop: every unit test of `scripts/release/` and `workflow-gates.test.ts` (179 pass), eslint on them, and both commands against the real repository, which only read. Both refused as they should: `finished-features` named 16 features, `tested-systems 53098175080` (CI on `develop`) said for both systems that the job ran on ubuntu-latest. Not run: the workflows themselves, svelte-check, all the rest of CI.
- **For the adviser, after the merge:** `gh workflow run release-prepare.yml --ref develop -f bump=stable -f dry_run=true`. Until the fold it fails in the step "Refuse a stable while a feature is neither Accepted nor Dropped" with "The stable release is refused, since features of Phase 0 to Phase 4b are neither Accepted nor Dropped:" and one line for each, such as "- DR-08 First stable release (Phase 4b): In progress". After the fold it prints the version, the notes and the pull request. DR-08.4 asks for this dry run besides its unit tests.
- Found on the way, not changed:
  - GitHub has no code scanning analysis of `main` yet (only of `develop` and pull requests), and answers the question for its open alerts with an empty list. So the check in Publish stable says "no alert is open" without an analysis. `develop`, which has the same code, is checked by Prepare release.
  - Publish stable creates the release before its files are built, as before. If a build then waits for a Mac, the release page is there without files until `gh run rerun <run> --failed` has passed.
  - After the default branch is switched, DR-01.1 and `repo-settings.ts` have to say `main` (step 6 in `08-releases.md`).
- Done: part 1. `hasDesignPreview` is in `apps/web/src/lib/design-preview-setting.ts`: `bun run dev` always has the preview, a build only with `PUBLIC_DESIGN_PREVIEW=true`. Set to true in `playwright.config.ts`, `playwright.performance.config.ts` (`draw-together-smoothness.spec.ts` opens the preview) and the `server-e2e-build` job; nowhere else.
- What is published is searched for the preview's code: `website.yml` (`scripts/design-preview-flag.ts --site website/out`, before the upload), `release.yml` (`--server-app apps/web/build`, in the app job), the image (`docker-image-checks.ts`, the bytes of its binary) and each release binary (`smoke-test-binary.ts`).
- CI on part 1's commit is still open. Ran on the laptop: eslint on the changed files, the unit tests of the changed scripts and workflows, and of the setting. Not run yet: svelte-check, the five app builds of `design-preview-flag.test.ts`, the new browser tests, the search of a real site and image, and every build without the preview. The search of a real release binary runs only in a run with server files, so part 2's dry run is its first.
- Written in part 2, pushed as `130cce2f`: `rust-desktop` in `ci.yml` runs on Windows and macOS on this branch too (the output `desktop` of its job `changes`), goes on after a failure (`--no-fail-fast`) and has the smaller debug information of the Linux job. The smoke test asks `/v1/openapi.json` and `/mcp` as well and wants 409 `setup_required` in JSON. eslint and the unit tests of these files passed on the laptop.
- **The next part begins here, before its own work, once both runs of `130cce2f` have ended.** When part 6 ended both were still open, and nothing had failed. In CI `rust (windows-latest)` (job 164457413676) and `rust (macos-latest)` (job 164457413683) were running, and most others waited. In Release four of the five builds had passed, macOS on Apple silicon the newest (macos-15-arm64, 15,994,497 bytes packed, smoke test passed); `x86_64-apple-darwin` was running. The first three passed on their own systems, smoke test included: Windows (windows-2025, 18,198,920 bytes packed), Linux x86_64 (17,362,675) and Linux arm64 (16,315,584); a job's log can be read before its run ends with `gh api --allow-escape-sequences repos/shibbirweb/dbtablesketch/actions/jobs/<job>/logs`. The commits after `130cce2f` are only local (the ends of part 2 and all of parts 3 to 6): a push cancels the CI run, so push only after reading it, and then read CI on the pushed commit too.
  - CI, run 53106711026: the jobs `rust (windows-latest)` and `rust (macos-latest)`. Look whether each ran on its own system (the runner, not the name, D4), then for clippy warnings (they end the job before the tests), every `FAILED` and `panicked`, `has overflowed its stack` (seen once on Windows) and a full disk. Read every other failed job too: this run also takes the place of part 1's, which was cancelled or still queued, so the list of what part 1 had not run is checked here.
  - Release, run 53106738666 (by hand, no tag, a dry run that publishes nothing): five jobs `release build (<target>)`, each with a passed smoke test, among its lines "no design preview" and the answers of `/v1/openapi.json` and `/mcp`. The sizes are in the log of `release publish`, step Report the dry run: write them here.
  - What fails is mended in the code, one commit each. To try a fix on one system without the rest of CI: `gh workflow run desktop-tests.yml --ref feat/stable-release -f systems='["windows-latest"]'`, with `-f test_arguments='-p dbtablesketch-server --test <file>'` for one file. It runs what is pushed. The workflow is temporary, the last part deletes it. Whether GitHub starts it by hand from a branch has not been tried; its first run, 53106705728, is the push that makes it known.
  - Write the numbers of the runs that passed here: they are the Done when of part 2. If only macOS is missing, name that and go on.
- Reading the code for paths, line ends, closed ports, file rights and clocks showed nothing that must fail on Windows. Suspects, if a test fails there: the time limits of `export_files_fixtures.rs` (500 ms) and `validation/tests.rs` (200 ms).
- The Mac part of `binaries.md` is from Apple's pages and the system's own texts; the dialog itself was not seen (verify on a Mac once the file exists). Sources: https://support.apple.com/en-us/102445 and https://support.apple.com/guide/mac-help/mh40616/mac.
- Checked by the adviser on 2027-01-01: the two runs of 130cce2f were read (facts in part 7), and the branch has feat/guided-tour, feat/offline-app, feat/merge-changes and develop at c0964237 merged in; 1453 of 1453 criteria have tests
- Left: what the two runs show, CI on the commits of parts 3 to 6, then part 7. The last part also puts the output `desktop` in `ci.yml` and its test back to `${{ github.ref == 'refs/heads/main' }}`.
- Parity tests: no `design-parity*` file changed: 68 `test(` calls in 33 files before and after (some are in loops).
- Budgets: the `js` job's bundle sizes are now those of a build without the preview, as published; its log has the numbers, which are not read yet. The panels of a server (`--server`) and the speed checks are still measured with the preview. No budget changed.
- The addresses `/design-preview/...` stay in the router's list of every build and answer 404; their small page files hold no preview code.
- No changelog line: no page ever linked to the preview.
- Decisions: D1 to D13.
- Files: part 6: the pages above, `docs/wiki-coverage.json`, `scripts/ci/backup-page.ts` with its test, `website/lib/download/download-commands.test.ts`, `website/lib/docs/keyboard-shortcuts-page.test.ts`, `.github/SECURITY.md`.
  Part 5: the pages above, `docs/wiki/sharing/snapshot-links.md`, `docs/wiki-coverage.json` and the new test.
  Part 4: `docs/wiki-coverage.json`, `scripts/wiki-coverage.ts` with its test, and the two merged files above.
  Part 3: `scripts/release/release-decisions.ts`, `release.ts`, `github-api.ts`, `release-assets.ts` with the tests, `release-workflows.test.ts`, `scripts/ci/workflow-gates.test.ts`, `release-prepare.yml`, `stable-publish.yml`, `release.yml`, `ci.yml`, `docs/plans/08-releases.md`.
  Part 2: `.github/workflows/ci.yml`, `.github/workflows/desktop-tests.yml`, `scripts/ci/workflow-gates.test.ts`, `scripts/release/smoke-test-binary.ts` with its test.
  Part 1: `design-preview-setting.ts`, `scripts/design-preview-flag.ts`, `docker-image-checks.ts`, `smoke-test-binary.ts`, the three workflows, `website/tests/e2e/no-design-preview*.ts`, `apps/web/tests/docker/no-design-preview.spec.ts`.
- Open questions: none.
