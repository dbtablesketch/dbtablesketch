# webmcp Tools for an agent in the browser (#1311)

Task B11 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, static and server mode (decision D35). The open page offers an agent in the person's browser four tools: it reads the schema and the rules of the database, opens a schema it wrote, and shows changes that the person applies or not. The owner (2026-12-29): any AI agent should be able to make a diagram with the app.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue webmcp part N from docs/plans/archive/webmcp/README.md.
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
- [x] Part 5 The switch, and ready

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
- D12 (2026-12-29, part 5): SV-05.7 is reworded for `api_open` and stays ticked. Reason: SV-05 is Accepted, and the acceptance check refuses an Accepted feature with an open criterion; its Rust test compares the new answer.
- D13 (2026-12-29, part 5): the switch counts in every open tab at once; the admin's `api_open` counts from the next load of a page. Reason: another tab of the same browser says so without a request, and asking the server again and again is not worth it for a setting that is turned off once.
- D14 (2026-12-29, part 5): the trial's token is `PUBLIC_ORIGIN_TRIAL_TOKEN`, put into the built page after the adapter has written it; the deploy of the website takes it from the repository variable `ORIGIN_TRIAL_TOKEN`. Reason: a `<meta>` before every script needs no code in the first load, and a page without a token stays byte for byte as it was.

## Handoff

- Done: parts 1 to 5. Everything is in `apps/web/src/lib/features/agent-tools/`, described in `11-ui-architecture.md`, Tools for an agent in the browser.
- Part 5: the switch (`agent-tools-preference.svelte.ts`, in the Preferences dialog of the editor, the start page and the design preview, texts in `i18n/agent-tools-switch-messages.ts`); `offer-while-allowed.svelte.ts`, which asks the switch and `api_open` before anything of the tools is loaded; `api_open` in `GET /api/instance/public`; the trial's token (`apps/web/src/lib/origin-trial.ts`, `vite.config.ts`, `website.yml`).
- `newMark` in `get-schema.ts` stays with `crypto.randomUUID()`: `Document.modelContext` is `[SecureContext]` in Chromium 159's definition (`model_context_supplement.idl`), so nothing calls it over plain HTTP.
- Tests by criterion, for the fold (e2e: `apps/web/tests/e2e/`, server: `apps/web/tests/server/`):
  - MC-08.1: e2e `agent-tools-in-browser`, `agent-tools-whole`; server `agent-tools-whole`; `agent-tools-state.svelte.test.ts`
  - MC-08.2: e2e `agent-reading`; `reading-tools.test.ts`; Rust `agent_text.rs`
  - MC-08.3: e2e and server `agent-suggest-changes`; the names of all tools in `agent-tools-whole-steps.ts`
  - MC-08.4: e2e and server `agent-suggest-changes`; `suggest-changes.test.ts`
  - MC-08.5: e2e and server `agent-open-schema`; `open-schema.test.ts`, `fill-empty-diagram.test.ts`, `schema-input.test.ts`
  - MC-08.6: e2e `agent-tools`, `agent-tools-in-browser` (plain HTTP); the size check of the js job
  - MC-08.7: e2e and server `agent-tools-switch`; `agent-tools-preference.svelte.test.ts`; Rust `sign_up.rs`
  - MC-08.8: e2e `agent-reading`; `reading-tools.test.ts`
- For the owner, the trial on the website: register `https://shibbir.me` for WebMCP at Chrome's origin trials (developer.chrome.com/origintrials), put the token into the repository variable `ORIGIN_TRIAL_TOKEN` (Settings, Secrets and variables, Actions, Variables), and let the website deploy again. The token has an end date and is renewed there. Without it the tools work only where a person turned WebMCP on in `chrome://flags`.
- What Chrome has (D35): stable 159 has `document.modelContext` only. Chrome 162 (planned 2027-02-02) ships `window.toolManager` with another shape; whoever plans 0.5.0 should add it then.
- Nobody has looked at how a dialog that is open when an agent suggests changes (Export, Preferences) looks beside the review.
- For the server's `/mcp` later: the three options of the Markdown export and `dialect_types_text` are ready. The contract is 47,015 characters, so about 700 are left before `get_dialect_rules` passes 48,000; `reading-tools.test.ts` fails then.
- #1332 (`api-reading`) is merged into develop (`8025a20e`), and develop is merged in here. That merge changed no file but this one, since the branch already had all of it.
- Sizes at `1c2cbef4` (gzip): first load 180,611 of 190,000 (180,142 before parts 4 and 5), all JavaScript 1,107,664 of 1,160,000, `core.wasm` 486,381 of 488,000, `export.wasm` 268,095 of 269,700 (260,798 on `feat/api-reading`). No budget was raised. `export.wasm` has 1,605 bytes left for whoever adds to it next.
- CI on `1c2cbef4`: one test of part 4 failed, `agent-reading.spec.ts` (MC-08.8). It counted the core workers' scripts, `blob:` addresses in the page's memory, as requests; they leave the page no more than a variable does, so the test passes over them now. `version-restore.spec.ts` (VH-04.1) was flaky there and passed on its second run. On `f290f110` all 62 checks passed, CodeQL too.
- Left: nothing in the parts. The adviser merges once every check on the head commit has passed.
- Files: the ones above; steps for the browser tests are in `apps/web/tests/e2e/agent-tools-pages.ts`, `agent-tools-whole-steps.ts` and `change-review-pages.ts`.
- Decisions: D1 to D14.
- Open questions: none.
