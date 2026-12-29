# webmcp Tools for an agent in the browser (#1311)

Task B11 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, static and server mode (decision D35). The open page offers an agent in the person's browser four tools: it reads the schema and the rules of the database, opens a schema it wrote, and shows changes that the person applies or not. The owner (2026-12-29): any AI agent should be able to make a diagram with the app.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue webmcp part N from docs/plans/tasks/webmcp/README.md.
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
| Worktree | `worktrees/webmcp` | 2026-12-29 |
| Branch | `feat/webmcp` from `origin/develop` at `b4f2ed16`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#1311] summary` | 2026-12-29 |
| Pull request | #1339 (draft; part 5 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #1311 (MC-08); part sub-issues #1334 to #1338 (label `part`) | 2026-12-29 |
| Criteria | MC-08.1 to MC-08.8 (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/webmcp`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1311] merge develop into feat/webmcp"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/webmcp/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only the adapter file knows the browser's API. The tools are plain functions with a name, a text, a JSON Schema and an answer in text; no package is added for it.
- No tool applies a change, saves, shares, exports, deletes or signs in, and no answer says that a change was made when it is only shown.
- A browser without the API loads none of this: the editor and the pages have the check whether it is there, and nothing else, in their first load.
- Texts for the agent and for the page go into i18n files of their own that load with the tools. They name no AI product.
- Another task runs beside this one on the server: leave `crates/dbtablesketch-server/src/features/api/` alone. `docs/wiki/` stays as it is.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-what-the-browser-has.md` | opus | #1334 | The adapter, tools that come and go with the page, and a way to test them (MC-08.1's half, MC-08.6) |
| 2 | `part-02-open-a-schema.md` | opus | #1335 | `open_schema` on the start page, the tools pages and in an empty diagram (MC-08.5) |
| 3 | `part-03-suggest-changes.md` | opus | #1336 | `suggest_changes` opens the review, and the person decides (MC-08.3, MC-08.4) |
| 4 | `part-04-read-the-schema.md` | opus | #1337 | `get_schema` and `get_dialect_rules`, from the source every door uses (MC-08.2, MC-08.8) |
| 5 | `part-05-the-switch-and-ready.md` | opus | #1338 | Turned off by the person or the admin, the whole way tested, and the pull request ready (MC-08.7, MC-08.1) |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 What the browser has (CI on its commit still open)
- [x] Part 2 Open a schema (CI on its commit still open)
- [x] Part 3 Suggest changes (CI on its commit still open)
- [ ] Part 4 Read the schema
- [ ] Part 5 The switch, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/webmcp`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the switch of MC-08.7 is in Preferences, in both builds, and the criterion is reworded so in part 5. Reason: `/settings` exists on a server alone (its pages answer not found in the static build), and Preferences holds what this browser keeps.
- D3 (2026-12-29, adviser): `GET /api/instance/public` says `api_open` too, asked only in a browser that has the API, and SV-05.7's list gets it. Reason: `/draw` and the tools pages are open without a session, so what only an account's answer says does not reach them.
- D4 (2026-12-29, adviser): the marks around a diagram's texts (MC-07.5) and the 48,000 characters (MC-07.6) are written in the core's Markdown export as options, with the random value given by the caller. Reason: the server's `/mcp` and the assistant answer the same text later, and the core makes nothing random by itself.
- D5 (2026-12-29, adviser): `suggest_changes` answers as soon as the review is shown, and does not wait for the person. Reason: a call that stays open for minutes is ended by the browser or the agent, and the agent would take that for a failure.
- D6 (2026-12-29, part 2): the tools pages offer their tools from `apps/web/src/routes/tools/+layout.svelte`, not from the frame. Reason: only the app has that layout, so the design preview's pages offer nothing without a prop through five components; going from one tools page to another keeps the tool.
- D7 (2026-12-29, part 3): `suggest_changes` is not offered over a comparison, while presenting and while a recovery offer waits, besides the cases of MC-08.4. While the code has errors it is offered, and the review says why Apply is off. Reason: a review cannot be shown over the first two and a recovery replaces the diagram; errors in the code pass, as in D28 of change-review.
- D8 (2026-12-29, part 3): the limit of a proposal's title (80, PR-01.4) is in `packages/core-protocol/proposal-limits.json`. Reason: MC-03.5 wants each limit from one source, and the server can read a JSON file too; there was none yet.

## Handoff

- Done: parts 1 to 3, in `apps/web/src/lib/features/agent-tools/`.
  - Part 1: `load-agent-tools.ts` (first load; `offerAgentTools(page)`), `agent-tools-state.svelte.ts` (offers what fits the page), `browser-tools.ts` (the adapter; a thrown `AgentToolError(code, message)` is answered as `code: message`), `agent-tool.ts` (types), `agent-tools-hook.ts` (`window.extraAgentTools` for the browser tests).
  - Part 2: `open-schema.ts`, `schema-input.ts`, `open-as-new-diagram.ts` (start page and tools pages), `fill-empty-diagram.ts` (the open, empty diagram).
  - Part 3: `suggest-changes.ts` (the tool, over `ReviewForAgent`, a part of `ChangeReviewState` that has no way to apply). `PageWithDiagram` has `isChangeable` and `changeReview`. Its codes: `wrong_input`, `review_open`, `does_not_run`, `not_shown`, `tool_gone`. Texts of all tools: `apps/web/src/lib/i18n/agent-tool-messages.ts`.
- How `suggest_changes` works:
  - It answers at `onShown`. When the tool was taken away or the call cancelled while the core worked, it closes the review there, before anything is drawn.
  - The counts in the answer are `reviewedChanges`' own, so they are those of the review's bar. On a large diagram that reads two documents once more.
  - What a proposal may not hold is refused by the core (`REFUSED_IN_PROPOSALS`), and nothing had to be added. The core's words for it name its request ("patch.review does not take diagram.update").
  - A dialog that is open when an agent calls (Export, Preferences) is not closed by the review. Nobody has looked at how that looks.
- The small thing asked of part 3: the core cuts a skipped statement to 100 characters already (`statement_summary_of`). A warning has no such limit, so `open-schema.ts` cuts every line to 200.
- For part 4:
  - The texts of `suggest_changes` name `get_schema` and its `with_ids`, which do not exist before part 4.
  - `agent-suggest-changes.spec.ts` has the list of the four names (`toolNames`) and only checks that no other tool is offered. Once all four are there, compare the lists as equal. Tests there and in `tests/server/agent-suggest-changes.spec.ts` that expect `[testToolName]` alone in a read-only diagram need the two reading tools added.
  - `proposal-limits.json` has only the title's limit; MC-03.5 also wants those of a message (2,000, PR-01.4) and an input.
- What Chrome has (D35, corrected): stable 159 has `document.modelContext` only. Chrome 162 (planned 2027-02-02) ships `window.toolManager` with another shape; whoever plans 0.5.0 should add it then.
- CI: on part 2's commit `1dc23341` no check had failed at 20:20; `js`, all e2e shards, the server e2e, performance, the docker image and CodeQL for Rust had not ended, and part 3's push cancels them. So the tests of part 2 have no result yet: `schema-input.test.ts`, `open-schema.test.ts`, `fill-empty-diagram.test.ts`, `agent-open-schema.spec.ts` (e2e and server).
- Not run yet from part 3: `suggest-changes.test.ts`, one more test in `open-schema.test.ts`, `tests/e2e/agent-suggest-changes.spec.ts`, `tests/server/agent-suggest-changes.spec.ts`.
- Local checks: Prettier, ESLint and the type check, whose only errors are the five imports of the WebAssembly modules that are not built here. No Rust changed.
- For part 4, first: read the check runs of part 3's commit and fix what failed. Compare "first load" in the js job's log with the one of `1673c0fc`.
- Files: the ones above, `apps/web/src/lib/features/shell/diagram-editor.svelte` (what the editor gives the tools); steps for the browser tests are in `apps/web/tests/e2e/agent-tools-pages.ts` and `change-review-pages.ts`.
- Checked by the adviser on the commit d3b1f931 and its files, nothing to fix; its CI was still open.
- Left: parts 4 and 5.
- Decisions: D1 to D8.
- Open questions: none.
