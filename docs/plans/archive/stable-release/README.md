# stable-release What the first stable release needs (#1270)

Task A12 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), the last one of milestone 1.0.0. After it the adviser cuts the last beta, accepts the features and runs Prepare release with `stable`.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue stable-release part N from docs/plans/archive/stable-release/README.md.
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
- [x] Part 7 Docs for AI, the whole, and ready (2027-01-01)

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

- Done: part 7, the last one. Parts 1 to 7 are written, pushed and checked; what each did is in its commits and in the Decisions.
- **CI**: on `b0241aa1` every check passed but two, RT-09.11 in `performance` and PG-19.8 in `e2e (app 4/6)`, both of other branches and mended in `feat/guided-tour` at `d17991ac`. That branch and `develop` at `533be445` are merged in here; the checks of the head commit say the rest.
  - **Windows and macOS** (D4, read from the runners): all Rust tests passed on windows-2025 (53135262347, on `db8ab7e2`) and on macos-26-arm64 (53139009637, on `dbfd54a5`; between the two only one test file changed). Three kinds of tests were mended for it, all in the tests, none in the server:
    - The log tests, see below.
    - `a_server_killed_during_a_run_of_batches_has_every_confirmed_one_once` (RT-04.8): macOS tells the end of a killed server's connection late while data was on its way, so the test stops after 2 seconds of silence. 10 of 25 runs failed before, 0 of 25 after (53127730983).
    - `mc_06_3_no_deep_argument_ends_the_process`: the server refuses a body that is too large before it has read it and closes. On macOS a client that reads only after sending then loses the answer, so the test reads while it sends, as HTTP clients do; 25 of 25 passed (53139013603). A program that sends first and reads later sees a cut connection in place of the 413 on a server on macOS.
  - Mended on the way: the offline versions are built again (`vite-version.config.ts` spread the app's config, a function since part 1), and `binaries.md` names the Download page without a link (WS-07.9).
  - Docs: **308 features described, 28 need no docs, 0 missing**, and the test allows no `missing` any more. New sections: With a key of your own (`assistant.md`), While the diagram is locked (`proposals.md`), Stable and beta (`index.md`, in place of Still in development). `api-tokens.md` says that `/v1` breaks nothing from 1.0.0 on (AP-11.4). The examples of `api-tokens.md` are read by the real core now (`user-docs-sql-and-json-examples.test.ts`); those of `connect-an-agent.md` were compared by a test already. What the assistant sends was compared with its consent's text and the server's code. The app was not opened in a browser.
  - README: no beta note, the tag `latest`, the single file, the assistant, the API and MCP, working offline. `getting-started.md` has `latest` too, each with one sentence about `beta` before 1.0.0 (D13). `SECURITY.md` and `/llms.txt` say nothing about modes or "under development".
  - Changelog: eight lines that were only about the design preview are out, and the two about server files are right for 1.0.0.
  - The log test that failed on Windows and macOS runs alone (`proposals_log.rs`), and so do the three others with the same race (`invitation_mail_secrets.rs`, `request_log.rs`, `email_queue_full.rs`): while one subscriber is registered, a line that a thread without one reaches first is turned off for the whole process (`tracing-core` 0.1.37, `callsite.rs`, `has_just_one`). `discussion_mails_waiting.rs` stays, since no test beside it reaches the line they look for.
  - Part 2's condition in `ci.yml` and `desktop-tests.yml` are gone: Windows and macOS are tested on `main` alone.
- Left: nothing of the plan. The adviser merges and goes the way to 1.0.0 below.
- Tests of the criteria: DR-08.4 `release-decisions.test.ts` and `release-workflows.test.ts`; DR-08.5 the same two, `release-assets.test.ts` and `workflow-gates.test.ts`; DR-08.6 `design-preview-flag.test.ts`, `website/tests/e2e/no-design-preview.spec.ts`, `apps/web/tests/docker/no-design-preview.spec.ts`; WS-03.4 `scripts/wiki-coverage.test.ts`.
- Release files of the dry run 53106738666, packed, each smoke-tested on its own system: Windows x86_64 18,198,920 bytes, Linux x86_64 17,362,675, macOS Intel 17,025,242, Linux ARM 16,315,584, macOS Apple silicon 15,994,497.
- **For the adviser, the way to 1.0.0** (`docs/plans/08-releases.md`, The way of a stable release):
  1. Merge the feature branches that this one holds first (#1547 is left; #1528 and #1542 are merged), then this one. When one of them gets another commit, merge it in here.
  2. The fold: tick DR-08.4 to DR-08.6 and WS-03.4, this plan to the archive.
  3. The last beta, then the features Accepted in `acceptance/README.md`; `bun scripts/release/release.ts finished-features` says what is left.
  4. The dry run that DR-08.4 asks for: `gh workflow run release-prepare.yml --ref develop -f bump=stable -f dry_run=true`. Before step 3 it has to refuse and name the features; after it, it prints the version and the notes.
  5. The same with `dry_run=false`, merge its pull request, then Promote and Publish stable. CI on `main` needs a Mac; without one the release waits.
  6. `main` becomes the default branch, then a pull request changes DR-01.1 and `repo-settings.ts`.
- After 1.0.0 is out, and nothing waits for it: the sentences "Before that release, write `beta`" (`docker.md`, `getting-started.md`, `README.md`) and "Until 1.0.0 is out" (`index.md`, `SECURITY.md`) can go. They stay true until then.
- Only a person can look at: the assistant with a real provider's key (`scripts/assistant/try-real-provider.ts`), installing the app on Windows, macOS and Linux and opening a file with a double click, and the Mac's dialog in `binaries.md` (verify).
- Found, not changed: about 17 older changelog lines still say "as in the design preview", which nobody can open. Changing them would show them as new in the next beta's notes, since the website compares them word for word. GitHub has no code scanning analysis of `main` yet, so Publish stable finds no open alert there without one having run.
- Decisions: D1 to D13.
- Files: part 7: the pages above, `docs/wiki-coverage.json` and its test, `README.md`, `CHANGELOG.md`, `.github/SECURITY.md`, `ci.yml`, `workflow-gates.test.ts`, `website/lib/llms/llms-text.ts`, `download-commands.test.ts`, the server tests named above with `common/inviting_server.rs`.
- Open questions: none.
