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
- [x] Part 3 Suggest changes (CI passed but for one wrong test, fixed in part 4)
- [x] Part 4 Read the schema (CI on its commit still open)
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
- D9 (2026-12-29, part 4): what an agent reads is three options of the Markdown export: `tables` (names), `mark` (the marks and the 48,000 characters together, so no caller gets one without the other) and `dialect_types` (the types as a text, in place of the diagram). Reason: they reach `export.wasm` through the request that is there, so `core.wasm` and the protocol's types stay as they are, and the server calls the same exporter.
- D10 (2026-12-29, part 4): `get_schema` gives no revision. Reason: it answers with unsaved changes, so the server's number would be wrong, and a diagram in a file has none.
- D11 (2026-12-29, part 4): the names a name in two schemas could mean are answered between the marks too, and the default schema is named (`public.users`). Reason: schema names are typed by people, and without the default one a table there could not be asked for.

## Handoff

- Done: parts 1 to 4, in `apps/web/src/lib/features/agent-tools/`.
  - Part 1: `load-agent-tools.ts` (first load; `offerAgentTools(page)`), `agent-tools-state.svelte.ts` (offers what fits the page), `browser-tools.ts` (the adapter; a thrown `AgentToolError(code, message)` is answered as `code: message`), `agent-tool.ts` (types), `agent-tools-hook.ts` (`window.extraAgentTools` for the browser tests).
  - Part 2: `open-schema.ts`, `schema-input.ts`, `open-as-new-diagram.ts` (start page and tools pages), `fill-empty-diagram.ts` (the open, empty diagram).
  - Part 3: `suggest-changes.ts`, over `ReviewForAgent`, a part of `ChangeReviewState` that has no way to apply.
  - Part 4: `get-schema.ts`, `get-dialect-rules.ts`, `read-for-agent.ts` (both ask `reader`, the editor's core session, for its export). Offered on every diagram on the screen, read-only ones too. Texts of all tools: `apps/web/src/lib/i18n/agent-tool-messages.ts`.
  - Part 4 in the core, `crates/dbtablesketch-core/src/export/`: `tables_by_name.rs`, `agent_text.rs` (`LONGEST_AGENT_TEXT`), `dialect_types_text.rs`; described in `09-core-interface.md`, Export.
- For the server's `/mcp` later: the three options and `dialect_types_text` are ready. The few lines before the contract (`patchIntroduction`) are in the page's texts alone. The contract is 47,015 characters, so about 700 are left before `get_dialect_rules` passes 48,000; `reading-tools.test.ts` fails then.
- CI on part 3's commit `d3b1f931`: one test failed, `agent-suggest-changes.spec.ts` (MC-08.4, an open review is not replaced). The test was wrong: the relationship of posts goes with the table, so 2 objects are removed. Fixed in a commit of its own.
- #1332 was not merged, so this branch has `feat/api-reading` up to `95be8c89` merged in. Merge this task after #1332.
- Not run yet from part 4: `crates/dbtablesketch-core/tests/agent_text.rs`, `reading-tools.test.ts`, `tests/e2e/agent-reading.spec.ts`, and the changed lists of tools in `agent-suggest-changes.spec.ts` (e2e and server).
- Local checks: Prettier, ESLint, clippy, `cargo fmt --check` and the type check, whose only errors are the five imports of the WebAssembly modules that are not built here.
- For part 5, first: read the check runs of part 4's commit and fix what failed. Compare the js job's sizes with those of `d3b1f931`: first load 180,142 of 190,000, `core.wasm` 486,426 of 488,000, `export.wasm` 259,231 of 269,700 (260,798 on `feat/api-reading`). No size of part 4 has been measured.
- Nobody has looked at how a dialog that is open when an agent suggests changes (Export, Preferences) looks beside the review.
- What Chrome has (D35, corrected): stable 159 has `document.modelContext` only. Chrome 162 (planned 2027-02-02) ships `window.toolManager` with another shape; whoever plans 0.5.0 should add it then.
- Files: the ones above, `apps/web/src/lib/features/shell/diagram-editor.svelte` (what the editor gives the tools); steps for the browser tests are in `apps/web/tests/e2e/agent-tools-pages.ts` and `change-review-pages.ts`.
- Checked by the adviser on the commits, part 4's code and texts, read whole on 2026-12-29: nothing to fix; its tests have not run yet.
- Left: part 5.
- Decisions: D1 to D11.
- Open questions: none.
