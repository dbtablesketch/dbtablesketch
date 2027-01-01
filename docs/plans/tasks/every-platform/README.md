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
- [x] Part 1 The app on Windows and macOS (2027-01-02; the runs on f07fcc66 still open)
- [ ] Part 2 Firefox and Safari
- [ ] Part 3 The server on each system
- [ ] Part 4 Held for the release, and ready

## Decisions

- D1 (2027-01-02, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/every-platform`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-02, adviser): also Firefox and Safari's engine, which the owner did not name. Reason: a Mac's own browser is Safari, so a feature that fails there does not work on macOS for many people.
- D3 (2027-01-02, adviser): the last beta does not wait for this task, 1.0.0 does. Reason: the owner asked for it with the stable release.

## Handoff

- Done: part 1, but for a run that has passed. `platforms.yml` runs the app's browser tests on Windows and macOS on one build made on Linux, and in Edge those of files and of the installed app; its report is `scripts/ci/platform-report.ts`. No test is skipped on a system.
- **First in part 2:** read both runs on `f07fcc66` and mend what they find: Platforms 53209968032 and CI 53209972740 (`gh run view <id> -R dbtablesketch/dbtablesketch`). The commit with this Handoff is not pushed, since a push cancels them: push only once both have ended.
- Not proven yet: no run has passed on both systems, and no CI run on Linux has come to its end for this part (they were cancelled or replaced). Best so far, run 53198436331: every job on Windows passed, Edge and the installed app too; on macOS the installed app and app 3/4 passed, app 1/4 failed for the redo alone, 2/4 and 4/4 were cancelled (in run 53190824446 4/4 passed, and 2/4 failed in three tests that wait now).
- Faults of the app, mended, each with a line in `CHANGELOG.md`:
  - Windows: copied tables were not known again when pasted with Ctrl+V, since the clipboard there ends lines with `\r\n` (SE-03.3, `clipboard-actions.svelte.test.ts`).
  - Mac: the top bar was 6 px too wide at 768 px, since the system's font is wider (AI-10.8, `menu-bar.svelte`, which the design preview uses too: its menus stand a little closer below 1024 px).
  - Every system: a redo pressed while the undo before it was on its way was dropped (CV-12.1). Undos and redos wait for each other now (SE-04.1, `core-session.svelte.test.ts`). The first version left Undo on in the Edit menu after the last step; `f07fcc66` mends that, and `take-to-ai-answer.spec.ts` has to show it.
- Habits of the tests, mended: the clipboard's line ends (`clipboard-steps.ts`), no `unzip` on Windows (`zip-steps.ts`), a browser profile with a path over 260 characters, requests of Edge's own pages, `Shift+` where a Mac shows its sign, the key End, arrow keys on a closed selector, and steps too quick for a menu's focus, a drop or a moving view (`waitForMenuFocus`; `waitUntilStill` wants three equal readings).
- Known: outside Linux the browser says its own system (`desktop-chrome.ts`) and CI runs one browser at a time, since all share the system's clipboard. Macs are slow and scarce: two to nine tests needed a second try in a whole run. `platforms.yml` also starts on a push to this branch; part 4 takes that out.
- For the adviser: in the design preview, Export right after typing in the code misses what was typed (CM-10.1); the real editor does not, and the preview was not changed.
- Checked by the adviser on Checked by the adviser 2027-01-02: committed, the runs on f07fcc66 still open
- Left: parts 2 to 4.
- Decisions: D1 to D3.
- Files: `.github/workflows/platforms.yml`, `scripts/ci/platform-report.ts`, `scripts/ci/platforms-workflow.test.ts`, `apps/web/tests/desktop-chrome.ts`, `apps/web/tests/e2e/clipboard-steps.ts`, `apps/web/tests/e2e/zip-steps.ts`; DR-08.8 in the acceptance files, unticked.
- Open questions: none.
