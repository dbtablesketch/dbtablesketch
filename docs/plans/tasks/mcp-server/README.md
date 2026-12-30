# mcp-server MCP on the server (#216)

Task A6 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D31). After it an agent connects to `/mcp` with an API token and has eight tools: it reads diagrams, makes new ones, makes links and proposes changes. Connect an agent on `/settings/tokens` and the website's reference pages are the next task, `mcp-setup-and-reference`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue mcp-server part N from docs/plans/tasks/mcp-server/README.md.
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
| Worktree | `worktrees/mcp-server` | 2026-12-30 |
| Branch | `feat/mcp-server` from `origin/develop` at `941a5ea2`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#216] summary` | 2026-12-30 |
| Pull request | #1412 (draft; part 10 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #216 (MC-01), with #217 (MC-02), #218 (MC-03), #219 (MC-04), #221 (MC-05), #222 (MC-06), #220 (MC-07), and what waited in AP-01, AP-10 and PR-07; part sub-issues #1402 to #1411 (label `part`) | 2026-12-30 |
| Criteria | MC-01.1 to MC-01.6, MC-02.1 to MC-02.6, MC-03.1 to MC-03.7, MC-04.1, MC-04.2, MC-04.4 to MC-04.6, MC-05.1, MC-05.2, MC-06.1 to MC-06.3, MC-07.1 to MC-07.6; and what waited for `/mcp`: AP-01.5, AP-10.8 and PR-07.2. MC-04.3 has its Rust test here and is ticked after `proposals-panel` (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/mcp-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#216] merge develop into feat/mcp-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/mcp-server/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A tool calls the service that the route of `/v1` calls, and writes no right, rule or limit a second time. The Handoffs in `docs/plans/archive/` of `api-tokens`, `api-reading`, `api-creating` and `proposals-server` say how each is called.
- What is known of `rmcp` in the part files was read in the source of 3.17.1. Read the source of the version that is used (`~/.cargo/registry/src/`), and the specification at modelcontextprotocol.io with `curl`, before relying on a behavior; write nothing of either from memory.
- Nothing of a call's arguments or of an answer is in a log line, at `trace` either: `rmcp` writes whole requests and answers there.
- Text that an agent reads is short, says what to do next, and holds nothing typed by a person outside of the marks.
- A new Rust test file is named in `scripts/ci/server-tests-on-both-databases.ts`. `docs/wiki/` stays as it is; the changelog gets its line in the last part.
- Another task may run beside this one in the editor or in the assistant: leave `apps/web/src/lib/` and `features/assistant/` alone. What both need of the core is there already (`agent_text.rs`).
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-endpoint-and-size.md` | opus | #1402 | `/mcp` with `rmcp`, no tool yet, in all three revisions, and the size of the image (MC-01.1, MC-01.2) |
| 2 | `part-02-door.md` | opus | #1403 | Token, origin, setup, switch and limit in front of it (MC-01.5, MC-01.6, MC-05.1, MC-05.2, MC-06.1, MC-06.2) |
| 3 | `part-03-wrong-requests.md` | opus | #1404 | The codes of MC-01.4, and a log that holds nothing of a call (MC-01.4, MC-02.4's half of the log) |
| 4 | `part-04-tool-list.md` | opus | #1405 | `mcp/tools.json`, the list by scope, the form of every answer, `get_dialect_rules` (MC-07.1 to MC-07.4, MC-03.5) |
| 5 | `part-05-reading-diagrams.md` | opus | #1406 | `list_diagrams`, `get_schema`, `get_diagram_link`, with marks and bounds (MC-03.1 to MC-03.4, MC-07.5, MC-07.6) |
| 6 | `part-06-visualize-schema.md` | opus | #1407 | `visualize_schema` and `mcp_anonymous` (MC-02) |
| 7 | `part-07-create-diagram.md` | opus | #1408 | `create_diagram`, and equal calls that are one (MC-04.1, MC-04.2, MC-04.5's half) |
| 8 | `part-08-proposing.md` | opus | #1409 | `propose_diagram_changes` and `get_proposal_status`; every tool is there (MC-03.6, MC-04.3's Rust half, MC-04.4 to MC-04.6) |
| 9 | `part-09-over-every-tool.md` | opus | #1410 | Tests that take each tool of the file along (MC-03.7, MC-06.3, MC-07.4 to MC-07.6 whole, AP-01.5) |
| 10 | `part-10-real-clients.md` | opus | #1411 | Two official clients and the conformance suite in CI, the docs, the pull request ready (MC-01.3) |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 The endpoint, and what it weighs (2026-12-30; the size is read from CI by part 2, see Handoff)
- [ ] Part 2 The door
- [ ] Part 3 Requests that are wrong, and the log
- [ ] Part 4 The tool list, and the first tool
- [ ] Part 5 Diagrams and their schema
- [ ] Part 6 A link without an account
- [ ] Part 7 Making a diagram, once
- [ ] Part 8 Proposing a change, and what became of it
- [ ] Part 9 Rights, bounds and attacks over every tool
- [ ] Part 10 Real clients, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/mcp-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): `initialize` that names a revision this server does not speak is answered with 2025-11-25, and every other request that names one gets 400 with `-32022` and the list; MC-01.2 is reworded so in part 1. Reason: the specification of the revisions with `initialize` demands an answer with a revision the server speaks, and the client then decides, so a 400 would break older clients that could go on.
- D3 (2026-12-30, adviser): the checks of the token, the origin, setup and the switch are layers in front of `rmcp`, as on `/v1`, and `rmcp` gets the person in the request's extensions. Reason: a refusal then looks at nothing of the body, and `/v1` and `/mcp` cannot drift.
- D4 (2026-12-30, adviser): the tools are written in `mcp/tools.json` and not with the macros of `rmcp`. Reason: MC-07.1 and the website's page (WS-08) want one file.
- D5 (2026-12-30, adviser): a call sent twice is found by a key the server makes, a hash of the tool's name and its arguments with sorted keys, in the table of `Idempotency-Key`, whose keys from a header cannot look like it. Reason: D31, and two requests at one moment are then handled by what `/v1` has.
- D6 (2026-12-30, adviser): the refusals in front of `rmcp` (401, 403, 409, 429) have the JSON body of `/v1`, not one of JSON-RPC. Reason: they are answers of HTTP, the criteria name AP-01.3's and AP-10's, and a client reads the status.
- D7 (2026-12-30, part 1): a request without `MCP-Protocol-Version` is refused with 400 and `-32020`, whether its `_meta` names a spoken revision or nothing does; `initialize` and a notification may go without it. When only `_meta` names a revision and it is not spoken, the answer is `-32022`. Reason: only clients before 2025-06-18 go without the header, and the specification 2026-07-28 says a server that does not support them must refuse so; `rmcp` would take such a request for 2025-03-26.

## Handoff

- Done: part 1. `POST /mcp` answers through `rmcp` 3.17.1 (features `server` and `transport-streamable-http-server`, no default ones) without a session or a stream, in 2026-07-28, 2025-11-25 and 2025-06-18. It has no tool yet: `tools/list` is empty and `tools/call` answers `-32602`. MC-01.2 is reworded by D2.
- Not run yet: every test of `tests/mcp_revisions.rs` (ten, on both databases). CI on part 1's commit was still open when the part ended, and so were the checks of the commit it began with (`b2cdcba6`).
- **Part 2 first**: read those check runs, and the size of the image in the log of the job `docker image`, step "Check the image's size against its budget". Before: 25,022,458 bytes, budget 26,740,000. Write the new number here and in D31 (`docs/plans/04-decisions.md`, The transport, where it says "(verify)"). When it is over the budget, look for what can be left out before raising it; `rmcp` has no smaller set of features that still serves HTTP.
- Checked by the adviser on the commit, by reading the check of the revisions, the route, the handler and the reworded criterion; its tests have not run yet.
- Left: parts 2 to 10.
- For part 2:
  - `/mcp` is open to everybody until its layers are there. They go into `mcp_routes` (`features/mcp/routes.rs`) after the two `.layer` calls, so that they stand outside of the check of the revision, which reads the body.
  - The tests already send a token with `read`. `tests/common/mcp_requests.rs` has `send_mcp` (a method in a revision, checked to be one JSON object with its id and no `Mcp-Session-Id`), `mcp_request` and `mcp_message` for a request that is changed first, `initialize_message` and `assert_mcp_error`.
  - A path below `/mcp` answers 404 `not_found` with the body of `/v1`; `/mcp/` is the endpoint too.
- For part 3: `refuse_other_revisions` (`features/mcp/revisions.rs`) reads the body before `rmcp` does and hands on what it cannot read, so the errors `-32700` and `-32600` are still those of `rmcp`. A body over `max_diagram_bytes` answers 413 `diagram_too_large` there. A header that is no text, or is there twice, is left to `rmcp`.
- For part 4: `McpServerHandler` (`features/mcp/server_handler.rs`) holds only the version; it is cloned for each request, so what it gets has to be cheap to clone. `rmcp` puts the request's `Parts`, with its extensions, into the `RequestContext`.
- Known of `rmcp` 3.17.1: it brings five crates (`futures`, `futures-macro`, `pastey`, `rmcp`, `sse-stream`), all with licenses on the allow list, and does not turn on `preserve_order` of `serde_json`. What this server does not offer (`subscriptions/listen` too) is an unknown method by its defaults, 404 in the newest revision.
- Local checks: `cargo check`, `clippy`, `cargo fmt --check`, prettier, eslint, the crates' licenses and pins pass. `bun run check` ends with five errors in `apps/web`, since this worktree has no built WebAssembly modules (`src/lib/core/wasm-modules/`); nothing there was changed.
- The next free migration number is 0028. The plan of `proposals-server` is in `docs/plans/tasks/proposals-server/` until its fold is on develop, then in `docs/plans/archive/proposals-server/`.
- A test in a file of `databaseTestFiles` that opens no database stands in `TESTS_WITHOUT_A_DATABASE` (`crates/dbtablesketch-server/tests/common/test_database.rs`), else the `acceptance` job fails.
- `assistant-panel` (#1400) runs beside this task, in the editor and in the core's undo history.
- Decisions: D1 to D7.
- Files: `crates/dbtablesketch-server/src/features/mcp/`, `tests/mcp_revisions.rs`, `tests/common/mcp_requests.rs`.
- Open questions: none.
