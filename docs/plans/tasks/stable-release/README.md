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
- [ ] Part 2 Windows and macOS again
- [ ] Part 3 The release refuses
- [ ] Part 4 A place in the docs for each feature
- [ ] Part 5 Docs of the editor
- [ ] Part 6 Docs of the server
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

## Handoff

- Done: part 1. `hasDesignPreview` is in `apps/web/src/lib/design-preview-setting.ts`: `bun run dev` always has the preview, a build only with `PUBLIC_DESIGN_PREVIEW=true`. Set to true in `playwright.config.ts`, `playwright.performance.config.ts` (`draw-together-smoothness.spec.ts` opens the preview) and the `server-e2e-build` job; nowhere else.
- What is published is searched for the preview's code: `website.yml` (`scripts/design-preview-flag.ts --site website/out`, before the upload), `release.yml` (`--server-app apps/web/build`, in the app job), the image (`docker-image-checks.ts`, the bytes of its binary) and each release binary (`smoke-test-binary.ts`).
- CI on part 1's commit is still open. Ran on the laptop: eslint on the changed files, the unit tests of the changed scripts and workflows, and of the setting. Not run yet: svelte-check, the five app builds of `design-preview-flag.test.ts`, the new browser tests, the search of a real site and image, and every build without the preview. The search of a real release binary runs only in a run with server files, so part 2's dry run is its first.
- Checked by the adviser on the Handoff, D8, D9 and the changed files were read; CI on the commit was still open
- Part 2 is under way: `rust-desktop` in `ci.yml` runs on Windows and macOS on this branch too (the output `desktop` of its job `changes`, which the last part puts back to `main` alone), and `.github/workflows/desktop-tests.yml` starts those tests by hand without the rest of CI (temporary, the last part deletes it). The smoke test asks `/v1` and `/mcp` as well. No run has ended yet.
- Left: parts 2 to 7.
- Parity tests: no `design-parity*` file changed: 68 `test(` calls in 33 files before and after (some are in loops).
- Budgets: the `js` job's bundle sizes are now those of a build without the preview, as published; its log has the numbers, which are not read yet. The panels of a server (`--server`) and the speed checks are still measured with the preview. No budget changed.
- The addresses `/design-preview/...` stay in the router's list of every build and answer 404; their small page files hold no preview code.
- No changelog line: no page ever linked to the preview.
- Decisions: D1 to D9.
- Files: `design-preview-setting.ts`, `scripts/design-preview-flag.ts`, `docker-image-checks.ts`, `smoke-test-binary.ts`, the three workflows, `website/tests/e2e/no-design-preview*.ts`, `apps/web/tests/docker/no-design-preview.spec.ts`.
- Open questions: none.
