# browser-tools-162 The browser's new names for a page's tools (#1562)

Chrome 162 (stable planned for 2027-02-02) ships WebMCP for everybody as `window.toolManager`, in another shape than the `document.modelContext` that the app knows (decision D35). Without this an agent in that browser finds no tools on our pages.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue browser-tools-162 part N from docs/plans/archive/browser-tools-162/README.md.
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
| Worktree | `worktrees/browser-tools-162` | 2027-01-01 |
| Branch | `fix/browser-tools-162` from `origin/develop` at `31776712`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1562] summary` | 2027-01-01 |
| Pull request | #1566 (draft; part 3 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | bug #1562; part sub-issues #1563 to #1565 (label `part`) | 2027-01-01 |
| Criteria | MC-08.1, MC-08.6 and MC-08.8 (ticked already; they then hold with the new names too) (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `fix/browser-tools-162`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1562] merge develop into fix/browser-tools-162"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/browser-tools-162/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The names of the browser's API stay in `browser-tools.ts` and the one condition in `load-agent-tools.ts` (D35, One adapter). No package is added.
- The four tools, their names, texts, inputs and answers stay as they are, and so does everything for a browser with `document.modelContext` alone.
- `merge-changes`, `offline-app`, `guided-tour` and `stable-release` are open beside this one and change `apps/web/tests/server/agent-tools-switch.spec.ts`; `guided-tour` and `stable-release` also change `preferences-dialog.svelte`, and `stable-release` writes `docs/wiki/`. Change none of these.
- CI has a long queue: a part commits as it goes and pushes once, at its end.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-both-names.md` | opus | #1563 | The adapter and the condition know `window.toolManager` and `document.modelContext`, with unit tests |
| 2 | `part-02-in-the-browser.md` | opus | #1564 | The Playwright steps of MC-08 with the new names |
| 3 | `part-03-ready.md` | opus | #1565 | D35 says what the adapter knows, and the pull request is ready |

## Status

- [x] Plan drafted 2027-01-01.
- [x] Part 1 Both names (2027-01-01; CI on its commit is still open)
- [x] Part 2 In the browser (2027-01-01; first run in CI with part 3's push)
- [x] Part 3 Ready (2027-01-01; the pull request is marked ready once every check on its head commit has passed)

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/browser-tools-162`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): where a browser has both names, the tools are offered under the new ones alone. Reason: Chrome keeps the old ones as a trial until 166, and a tool must not be there twice.
- D3 (2027-01-01, adviser): no line in the changelog: `[Unreleased]` already says that the tools work in browsers that let a page offer tools (WebMCP). Reason: the changelog is written for users.
- D4 (2027-01-01, part 1): `open_schema` and `suggest_changes` have the `effectHint` `modifies`. Reason: the draft uses it for a change that is easily undone, which fits an unsaved diagram and a review that the person decides on (MC-08.3). `unknown` means that the author said nothing, and the draft lets a careful agent treat it as `consequential`.
- D5 (2027-01-01, part 2): the test with both names has a spec file of its own, `agent-tools-both-names.spec.ts`. Reason: the old names are the browser's own there, behind a start argument, which Playwright takes for a whole file only; the other tests need a browser with the new names alone, so that they go through the condition in `load-agent-tools.ts`.

## Handoff

- Done: parts 1 to 3. Part 3 changed D35 alone (One adapter: both names, which one wins, the hints, when the old names go) and pushed the commits of part 2 with its own. The app's code is as part 1 left it.
- CI: when this was written nothing of the task had run: on `ef995d82` every test job was still queued, and its runs were cancelled for the push of part 3. So the six Playwright tests, svelte-check, the whole unit suite and the size budget run for the first time on the head commit. #1566 is a draft until every check there has passed; a fix after this commit has a commit of its own.
- Size: the first load and all JavaScript, before and after, are in the description of #1566, from the `js` job. They are not here, since the numbers come after this commit and another push would start every check again.
- Left: nothing in the plan. The adviser checks the head commit's check runs, merges and folds.
- When Chrome 162 is out: one line of the wiki changes, `docs/wiki/ai-and-programs/your-own-ai.md` line 126, "Chrome, with WebMCP turned on in `chrome://flags`;" (from 162 on it needs no flag). Not changed here, since it is still true and `stable-release` is changing the wiki.
- When Playwright has Chromium 162: `--enable-blink-features=WebMCPv2` takes the place of the stand-in in `new-tool-names.ts`; the steps there stay.
- When Chrome's trial has ended (166): the old names go from `browser-tools.ts`, the condition in `load-agent-tools.ts` and the tests.
- Found: a new `ToolSource` has no tools at first. They come in a later task, with a `change` event, so the steps keep one `ToolSource` and ask again until the tools are there. The adapter is not touched by this.
- Decisions: D1 to D5; D2 and D4 are in D35 too.
- Files: `browser-tools.ts`, `load-agent-tools.ts` and `browser-tools.test.ts` in `apps/web/src/lib/features/agent-tools/`; `new-tool-names.ts`, `agent-tools-new-names.spec.ts` and `agent-tools-both-names.spec.ts` in `apps/web/tests/e2e/`; `docs/plans/04-decisions.md`.
- Open questions: none.
