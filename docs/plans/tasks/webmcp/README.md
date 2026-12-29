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
- [ ] Part 2 Open a schema
- [ ] Part 3 Suggest changes
- [ ] Part 4 Read the schema
- [ ] Part 5 The switch, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/webmcp`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the switch of MC-08.7 is in Preferences, in both builds, and the criterion is reworded so in part 5. Reason: `/settings` exists on a server alone (its pages answer not found in the static build), and Preferences holds what this browser keeps.
- D3 (2026-12-29, adviser): `GET /api/instance/public` says `api_open` too, asked only in a browser that has the API, and SV-05.7's list gets it. Reason: `/draw` and the tools pages are open without a session, so what only an account's answer says does not reach them.
- D4 (2026-12-29, adviser): the marks around a diagram's texts (MC-07.5) and the 48,000 characters (MC-07.6) are written in the core's Markdown export as options, with the random value given by the caller. Reason: the server's `/mcp` and the assistant answer the same text later, and the core makes nothing random by itself.
- D5 (2026-12-29, adviser): `suggest_changes` answers as soon as the review is shown, and does not wait for the person. Reason: a call that stays open for minutes is ended by the browser or the agent, and the agent would take that for a failure.

## Handoff

- Done: part 1, in `apps/web/src/lib/features/agent-tools/`.
  - `load-agent-tools.ts` (first load): `offerAgentTools(page)`, called while a component is made. The start page's frame, the tools pages' frame and the editor call it. It holds the one condition, `"modelContext" in document`, since importing the adapter for it would put the adapter in the first load.
  - `agent-tools-state.svelte.ts`: `openAgentTools(page)` makes the tools of one opening once, and an effect offers them. `AgentToolSet.offer(tools)` compares by tool object: one that stays is left alone, so its running call goes on.
  - `browser-tools.ts`: the adapter. A thrown `AgentToolError(code, message)` is answered as `code: message`, any other error as `tool_failed: ...`, a call after the end as `tool_gone: ...`.
  - `agent-tool.ts`: `AgentTool` and `AgentPage`. Texts: `apps/web/src/lib/i18n/agent-tool-messages.ts`.
  - `agent-tools-hook.ts`: `window.extraAgentTools` gives the browser tests a tool of their own, in builds with the design preview only. The app itself offers no tool yet.
- What Chrome has (D35, corrected): stable 159 has `document.modelContext` only. Chrome 162 (planned 2027-02-02) ships `window.toolManager` with another shape; the adapter does not know it, by this part's rule to support released browsers only. Whoever plans 0.5.0 should add it then.
- Not known yet, since nothing was run here (CI on part 1's commit is open):
  - No test of this part has run: `browser-tools.test.ts`, `agent-tools-state.svelte.test.ts`, `agent-tools.spec.ts`, `agent-tools-in-browser.spec.ts`.
  - Whether Playwright's Chromium (159.0.8154.6) gives the API with `--enable-blink-features=WebMCP`. Its source has the feature under that name. If it does not work, `agent-tools-pages.ts` needs a stand-in.
  - The growth of the first load: a build needs the WebAssembly modules, which this worktree has not built. Compare "first load" in the js job's log with the one of `1673c0fc`.
- Local checks: Prettier and ESLint on the files of this part, and the type check. The type check's only errors are the five imports of the WebAssembly modules that are not built here.
- For part 2: read the check runs of part 1's commit first and fix what failed. Then add `open_schema` where `openAgentTools` makes `tools`, and put what it needs into `AgentPage`. The tool closes over that and reads the current state when it is called. Opening a diagram from the start page ends the start page's tools, so `signal` is aborted by the tool's own success: check it before opening, not after.
- `tools-page-frame.svelte` is also used by the design preview's tools pages, which therefore offer the tools as well; part 2 decides whether `open_schema` belongs there.
- Files: the ones above, and in `apps/web/tests/e2e/` `agent-tools-pages.ts` (steps: list, call and keep a tool, find the tools' code in the scripts), `agent-tools.spec.ts` (without the API) and `agent-tools-in-browser.spec.ts` (with it).
- Part 1's commit `1baf51f5`: `js` failed, because `agent-tools-state.svelte.test.ts` read a constant that only a build defines; mended at the start of part 2.
- Check runs of `1673c0fc` when this part ended: 56 passed, 4 still queued, none failed.
- Checked by the adviser on the commit 1baf51f5 and its files; one small thing is asked of part 2; its CI was still open.
- Left: parts 2 to 5.
- Decisions: D1 to D5.
- Open questions: none.
