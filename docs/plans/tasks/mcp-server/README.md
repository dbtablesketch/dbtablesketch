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
- [x] Part 2 The door (2026-12-30; its tests run in CI after the push, see Handoff)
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
- D8 (2026-12-30, part 2): the token, the switch and the limit stand in front of the endpoint only, so a path below `/mcp` answers 404 without a token, as an unknown path of `/v1` does; the origin and setup stand in front of both. Reason: clients look for a sign-in at `/mcp/.well-known/openid-configuration` too, and a 401 there would not tell them that there is none.
- D9 (2026-12-30, part 2): `GET /mcp` from another site is told what it is told from anywhere, 401 without a token and 405 with one, since SV-04.13 looks only at methods that change something. Reason: one check for `/api` and `/mcp`, and nothing runs or can be read there.

## Handoff

- Done: part 2. In front of `/mcp` stand, in this order, the origin, setup, the switch `api_open`, the token (any scope) and the limit: the layers of `/v1` and `/api`, added in `mcp_routes` (`features/mcp/routes.rs`). Paths that begin with `/.well-known/oauth-` or `/.well-known/openid-configuration` answer 404 as JSON (`serve_app_path` in `routes.rs`, `GET` and `HEAD`; another method is 405 there, as on every page path).
- Also done: the check of the revision reads each field of a message by itself (`MessageStart` in `features/mcp/revisions.rs`), so a request without the header is refused with `-32020` whatever type its other fields have, and so is a list of messages. A body that is no JSON goes on to `rmcp`.
- CI on part 1's commit `654b77d3`, read by part 2: seven of the ten tests of `tests/mcp_revisions.rs` failed on both databases, since their requests had no `Host`, which `rmcp` refuses with 400 in plain text. Every client sends one, so `mcp_request` of the tests does now (`2406a70d`). Everything else that had ended passed; the e2e and performance jobs still ran. The image has 25,858,608 bytes, 836,150 more than before and within the budget of 26,740,000; D31 has the number.
- Part 3 has read CI on `3198ff8e`: one test failed on both databases, `mc_01_2_a_field_of_another_type_does_not_hide_that_the_header_is_missing`. A request without the header whose `_meta` names a spoken revision went on to `rmcp`, which looks at the form of the message first; it is refused with `-32020` in front of it now.
- **Part 3 first**: read the check runs of part 2's commit; CI on it was still open when the part ended. Not run yet: `tests/mcp_door.rs`, `tests/mcp_limit.rs`, `tests/no_oauth.rs`, the new tests in `tests/v1_closed.rs` and `tests/mcp_revisions.rs`, the `/mcp` half of `tests/api_tokens_ending.rs`, and what follows the first request in the seven tests that failed.
- Which test holds what: MC-01.5, MC-01.6 (setup) and MC-05.1 in `mcp_door.rs`, the endings of AP-01.6 and `sign_in_again` for both doors in `api_tokens_ending.rs`, MC-01.6 (the switch) and AP-10.8's half in `v1_closed.rs`, MC-06.1 and MC-06.2 in `mcp_limit.rs`, MC-05.2 in `no_oauth.rs` and `mcp_door.rs`.
- Checked by the adviser on the commits, by reading the layers and their order, the check of the revisions, the paths of a sign-in and what each test names; D8 and D9 are accepted; its tests have not run yet.
- Left: parts 3 to 10.
- For part 3:
  - A refusal of a layer has the JSON of `/v1`, and nothing of the body is read before it. A wrong request needs a working token in its test, else it gets 401. `tool_list_request` (`tests/common/mcp_requests.rs`) makes a right request to change.
  - `rmcp` answers a missing or broken `Host` with 400 in plain text and writes the host to the log at `warn`.
  - Without the header, a JSON value that is no object gets `-32020` and not `-32600`; with a spoken one it reaches `rmcp`. A message without `method` reaches `rmcp` either way.
  - A body over `max_diagram_bytes` answers 413 `diagram_too_large` in `refuse_other_revisions`. A header that is no text, or is there twice, is left to `rmcp`.
- For part 4:
  - The person is a `TokenBearer` in the extensions of the request's `Parts`, which `rmcp` puts into the `RequestContext`. A token with `read` gets in, so a tool that needs `read_write` checks the scope itself.
  - Left for the first tool: send each refusal (origin, setup, switch, token, limit) with a call that would run it, and see that it did not run (MC-01.5, MC-06.2). `messages()` in `mcp_door.rs` already calls `get_schema`.
  - `McpServerHandler` (`features/mcp/server_handler.rs`) holds only the version; it is cloned for each request, so what it gets has to be cheap to clone.
- For part 6: a request without a token ends in `require_token`, which counts it for its address and answers 401. `mcp_anonymous` has to change that for `/mcp` alone, and keep the count.
- Known of `rmcp` 3.17.1: it brings five crates (`futures`, `futures-macro`, `pastey`, `rmcp`, `sse-stream`), all with licenses on the allow list, and does not turn on `preserve_order` of `serde_json`. What this server does not offer (`subscriptions/listen` too) is an unknown method by its defaults, 404 in the newest revision.
- Local checks: `cargo check` and `clippy` (the server and the changed test files), `cargo fmt --check`, and prettier and eslint on the changed script pass. `bun run typecheck` ends with the five known errors in `apps/web`, since this worktree has no built WebAssembly modules (`src/lib/core/wasm-modules/`).
- The next free migration number is 0028. The plan of `proposals-server` is in `docs/plans/tasks/proposals-server/` until its fold (#1413) is on develop, then in `docs/plans/archive/proposals-server/`.
- A test in a file of `databaseTestFiles` that opens no database stands in `TESTS_WITHOUT_A_DATABASE` (`crates/dbtablesketch-server/tests/common/test_database.rs`), else the `acceptance` job fails.
- `assistant-panel` (#1400) runs beside this task, in the editor and in the core's undo history.
- Decisions: D1 to D9.
- Files: `crates/dbtablesketch-server/src/features/mcp/`, `src/routes.rs`, `tests/mcp_door.rs`, `tests/mcp_limit.rs`, `tests/no_oauth.rs`, `tests/common/limit_steps.rs`.
- Open questions: none.
