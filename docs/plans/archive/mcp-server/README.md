# mcp-server MCP on the server (#216)

Task A6 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D31). After it an agent connects to `/mcp` with an API token and has eight tools: it reads diagrams, makes new ones, makes links and proposes changes. Connect an agent on `/settings/tokens` and the website's reference pages are the next task, `mcp-setup-and-reference`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue mcp-server part N from docs/plans/archive/mcp-server/README.md.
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
- [x] Part 3 Requests that are wrong, and the log (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 4 The tool list, and the first tool (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 5 Diagrams and their schema (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 6 A link without an account (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 7 Making a diagram, once (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 8 Proposing a change, and what became of it (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 9 Rights, bounds and attacks over every tool (2026-12-30; its tests run in CI after the push, see Handoff)
- [x] Part 10 Real clients, and ready (2026-12-30; the pull request is marked ready once every check on its head commit has passed)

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
- D10 (2026-12-30, part 3): in the revisions with `initialize`, an unknown method stays 200 with `-32601` inside; MC-01.4 is reworded so. Reason: they ask for one JSON object as the answer to a request, and give 404 the meaning that a session has ended.
- D11 (2026-12-30, part 3): of the target `rmcp` only errors are logged, not `warn` as the part said. Reason: at `warn` it writes the `Host`, the id of a request and its refusal, and the revision that `initialize` names.
- D12 (2026-12-30, part 3): `initialize` whose header names another revision than its body answers `-32020` and not the `-32600` of `rmcp`, and `initialize` with wrong parameters `-32602` and not `-32601`. Reason: MC-01.4 has one code for a header that does not fit, and an unknown method would say that the server has no `initialize`.
- D13 (2026-12-30, part 4): `get_dialect_rules` needs both `dialect` and `part`, also for the patch format, which is the same for every database. Reason: the schema of an input and the reading of it have to say the same, and "only with `types`" would need a combination at the top of the schema, which some programs refuse.
- D14 (2026-12-30, part 4): an optional argument may be `null` in the schema and counts as left out, as in `/v1`; a required one may not. A program may keep the list of the tools for five minutes (`ttlMs`). Reason: models send `null` for what they leave out, and the list changes only with the server's version.
- D15 (2026-12-30, part 4): the limits in the patch answer are the constants the server checks with, and a test compares them with `proposal-limits.json`, in place of reading that file in the server. Reason: the answer then cannot differ from the rule.
- D16 (2026-12-30, part 5): `get_schema` takes at most 500 names in `tables`. Reason: each is looked for in the whole diagram, and more never fit in one answer.
- D17 (2026-12-30, part 5): an answer has the first 120 characters of a diagram's name, and a page of `list_diagrams` that would be too long ends earlier, with the cursor of the last diagram shown. Reason: neither names nor ids have a longest length in the file format, and no diagram may be lost (MC-07.6).
- D18 (2026-12-30, part 5): the tools take ids of diagrams of at most 200 characters; a longer one is `not_found`, and the list says that it is too long. Reason: any text can be an id, the app's own have 36 characters, and an address repeats it up to twelve times as long.
- D19 (2026-12-30, part 5): the addresses and ids stand between the marks too, not only the names. Reason: an id is a text that a person's program chose.
- D20 (2026-12-30, part 6): `visualize_schema` gives a link of at most 47,000 characters, not 64,000; MC-02.3 and D31 are reworded so. Reason: MC-07.6 allows no answer above 48,000, and part of a link opens nothing. The app still opens links of 64,000.
- D21 (2026-12-30, part 6): the link always has `?driver=`, also when no dialect was given and none was found, which is MySQL then. Reason: the app would take the same one, and the diagram that opens is then the one that was counted.
- D22 (2026-12-30, part 6): whether a link would be too long is looked at before the schema is read and before the call waits in the queue. Reason: strangers can then use the server's time only for what fits in a link.
- D23 (2026-12-30, part 6): without a token means without the header `Authorization`. Any such header that is no working token is 401, also an empty one or `Basic`; a session's cookie is not looked at. Reason: MC-02.5, a token that was set up wrongly must never look like a server with one tool.
- D24 (2026-12-30, part 6): of what the import did not keep, `visualize_schema` tells the lines alone, at most 10. Reason: the agent has its input, and nothing of it is then outside of the marks. `create_diagram` has the warnings themselves (MC-04.1).
- D25 (2026-12-30, part 7): a call whose equal first one still runs looks again every 250 ms for 30 seconds, then answers `busy` and says that the same call is still running. When the first one fails, the waiting one does the work itself, so it can wait for a place of the imports after that. Reason: a model would not try again after 409, and the row in the database is what two servers share.
- D26 (2026-12-30, part 7): only an argument that is `null` counts as left out, not a `null` deeper in a patch. Reason: there it takes a value away, so it is another call.
- D27 (2026-12-30, part 7): when the first diagram has left the token's place, the same call answers `not_found` and says to use another name, and makes none. Reason: that is what `/v1` does (AP-06.6), and its words speak of a header.
- D28 (2026-12-30, part 7): a message to `/mcp` without a token has at most 512 KiB, else 413 `diagram_too_large`. Reason: no link needs more, also with each character escaped, and strangers cannot fill the memory.
- D29 (2026-12-30, part 8): when a patch does not run, the server says so in a sentence of its own, and the core's words stand between marks after it. Reason: they can quote names of the diagram (MC-07.5), and an agent needs them to correct the patch.
- D30 (2026-12-30, part 8): `get_proposal_status` and an equal call of `propose_diagram_changes` say the same of a proposal, from one function (`proposal_text.rs`). Its title is shown and its message is not. Reason: MC-04.5 for a proposal that was decided meanwhile; the message is for the person.
- D31 (2026-12-30, part 8): a proposal of a diagram whose id has more than 200 characters, which only `/v1` can make, is `not_found` for `get_proposal_status`. Reason: D18, its address would have no longest length.
- D32 (2026-12-30, part 9): when the first proposal of an equal call is deleted while the call looks for it, `propose_diagram_changes` answers `not_found`, says that the same call made a proposal that is not there any more, and names another title. Reason: `list_diagrams` does not help there, and `create_diagram` says the same of its first diagram.
- D33 (2026-12-30, part 9): the deep arguments go to the real binary in `v1_deep_bodies.rs`, not to `deep_inputs.rs` as the part said. Reason: only there can a test see that the same process goes on, and the helpers are there.
- D34 (2026-12-30, part 10): the clients and the suite are Playwright specs on Node in the `server e2e` jobs, not scripts on Bun as the part said. Reason: the server's fixture and the reports for `acceptance` are there, and Playwright runs on Node.
- D35 (2026-12-30, part 10): the suite runs every scenario of a revision, also those that are left out. An entry that passes fails the test, and so does a scenario or a check the suite does not have. Reason: the file cannot go stale, and the form of each answer is checked everywhere.
- D36 (2026-12-30, part 10): the changelog and the landing page's comparison say that agents list, read and make diagrams, and nothing of proposals. Reason: nobody can review one before `proposals-panel`, which adds that.
- D37 (2026-12-30, part 10): `initialize` as a request of 2026-07-28, with that revision in its header and in `_meta`, is an unknown method, 404 with `-32601`. Without the `_meta` it is an older client that asks for that revision, and D2 stays. Reason: the conformance suite found it; that revision has no `initialize`, and only its requests have the `_meta`.


## Handoff

- Done: part 10, the last. `apps/web/tests/server/mcp-clients.spec.ts` connects the official client of 2026-07-28 and the official SDK of 2025-11-25 (MC-01.3); `mcp-conformance.spec.ts` runs the conformance suite in all three revisions through `mcp-token-proxy.ts`, since the suite has no option for a token. What is left out stands in `scripts/ci/mcp-conformance-left-out.json`, one reason each. The suite found one mistake of the server, D37. The packages are exact development dependencies of `apps/web`.
- CI on part 9's commit `9927d0f4`: all passed but `mc_06_3_no_deep_argument_ends_the_process`, on both databases. The test was wrong, not the server: without a token a message above 512 KiB is 413 (D28), and the test now expects that.
- PF-04.1 (`pictures-speed.spec.ts`) failed once on `207494e4` with a task of 94 ms while typing, none of it of the pictures. This branch changes no code of the editor, and the test has failed so on a commit of docs before; the next commit runs it again, and no limit is widened.
- The size of the image: 25,962,183 bytes of gzip on `9927d0f4`, after 25,858,608 in part 1, of a budget of 26,740,000.
- The suite runs against a server with a public URL. Without one the server takes the request's own `Host` for its name (SV-04.13), so `dns-rebinding-protection` would fail there; a token is needed all the same.
- For `mcp-setup-and-reference`: the tools are in `crates/dbtablesketch-server/mcp/tools.json`; the address is the server's with `/mcp`; a program sends `Authorization: Bearer <token>`, and its client adds `MCP-Protocol-Version` and, in the newest revision, `Mcp-Method` and `Mcp-Name`. No release carries `tools.json` or `openapi/v1.json` as an asset yet: D31 wants both, and that task adds them.
- For `proposals-panel`: MC-04.3's browser half ("Sara, through MCP"), and the changelog's and the comparison's words about proposals (D36).
- Equal calls: `keyed_call(&bearer, TOOL_NAME, &arguments)` before the tool takes an argument, and `first_call_still_runs()` for `StillCreating`, both in `equal_calls.rs`, for both tools that write. `ProposalService::send` answers a `SentProposal`: the proposal as it is now, and `was_there_already`.
- Proposals: `/v1` and the tool read title, message and patch with one function, `SendProposalFields::read(sent_through)`. `finding_failure` in `named_diagram.rs` gives `not_found` of a diagram its one text, also when the level ended while the patch waited.
- A `ToolFailure` also has a `next_step` of its own now, for a tool that knows better than the general sentence (`None` keeps that one). `MakingError::FirstDiagramGone` is told apart from other `not_found`s; `making_error` gives it the words of `/v1`.
- `schema_input.rs` has `take_named_diagram_order` beside `take_diagram_order`. `quoted_line(&answer, "id")` in `tests/common/mcp_answers.rs` reads a line between the marks.
- Without a token: `refuse_while_closed` leaves the setting in the request, `require_token` lets it in where `TokenCheck` has `can_allow_anonymous` (`/mcp` alone), counts it for its address and leaves `WithoutToken`. A tool is there for anybody only when its `for_anybody` gives a `ToolForAnybody`, which gets no person, so a new tool is closed by itself. `ToolList` takes a `Caller`.
- Who hangs up while waiting for an import's place now leaves the queue's count too (`import_places.rs`).
- To add a tool: a type in `tools/` with `McpTool`, a line in `registered_tools(state)`, which gives it the `AppState` to take its services from with `from_ref`, its entry in `mcp/tools.json` and its name in `TOOL_NAMES` of `tests/mcp_tool_list.rs`.
- Arguments: `take_required` and `take_optional` take the refusal and a function that reads the value (`null` is left out), `take_choice` reads a required name of a list, `check` takes over what `/v1` found wrong, then `finish` refuses what is left.
- Answers: a tool gives `Result<String, ToolFailure>`. A `ToolFailure` is an `AppError`, which `?` turns into one, with an `explanation` where the tool has more to say; it stands before the next step, and what a person typed goes between marks in it. `next_step` is general now: for `not_found` it says to check the id, and `find_diagram` adds that `list_diagrams` has the diagrams; `get_proposal_status` has its own explanation. `forbidden`, `too_many_proposals` and `format_too_new` have the general sentence. `link_too_long` is `AppError::LinkTooLong`, which only this tool answers.
- Marks: `AnswerMark::random()` in `marked_text.rs`, one for each answer, with `around`, `quoted` for a text on one line and `shortened`. The core's `text_between_marks` was public already, so the core is unchanged. The assistant has a `RequestMark` that does the same; it was left alone, and the two can become one when no other task is in `features/assistant/`.
- Diagrams: `named_diagram.rs` has `take_diagram_id`, `find_diagram` (for the token's place, one answer for every reason) and `PATHS_SENTENCE` for a server without a public URL. AP-03.2's addresses are paths then, not `null` as the part file said.
- `public_message` of `invalid_schema` can quote names of the diagram for a proposal: `tool_answer.rs` puts no marks around it, so `propose_changes.rs` moves the core's words into `explanation` (D29).
- Tests: `marked_answer` in `tests/common/mcp_answers.rs` cuts an answer at its marks into `inside` and `outside`, `assert_refused_arguments` sends cases to a tool and to its schema, `refused_names` reads the names of a refusal. `call_tool` calls a tool; `send_mcp` checks every answer (one text, at most 48,000 characters, only listed codes) and records the codes. `scripts/ci/mcp-codes-met.ts` fails for a listed code no test got, from the moment a list has the tool. `mcp_proposals.rs` tries every code of the two new tools, and no code had to be added to the file or taken out.
- `insufficient_scope` is held by a unit test in `tool_list.rs`, and `mcp_tool_list.rs` tries it for each tool that writes and is there, both now.
- Which test holds what: MC-03.3 (with `propose_diagram_changes`), MC-03.6, MC-04.3 (the Rust half), MC-04.4, MC-04.5 for proposals and MC-04.6 in `mcp_proposals.rs`, with MC-06.3's half for this tool, PR-07.2 for `/mcp` in `proposals_of_accounts.rs`, MC-04.1 and MC-04.2 in `mcp_creating.rs`, with MC-06.3's half for this tool, MC-04.5 for diagrams in `mcp_equal_calls.rs`, MC-03.1 to MC-03.4 in `mcp_reading.rs`, MC-07.5 and MC-07.6 in `mcp_marks.rs`, MC-07.1 to MC-07.4 in `mcp_tool_list.rs`, MC-03.5 in `mcp_dialect_rules.rs`, MC-01.4 in `mcp_wrong_requests.rs`, MC-02.1 to MC-02.4 and MC-02.6 in `mcp_visualize_schema.rs`, with MC-06.3's half for this tool, MC-02.5 in `mcp_anonymous.rs`, the log's half of MC-02.4 in `mcp_log.rs`, the links in a browser and the switch of the setting in `apps/web/tests/server/mcp-link.spec.ts`, MC-01.5, MC-01.6 (setup) and MC-05.1 in `mcp_door.rs`, the endings of AP-01.6 and `sign_in_again` for both doors in `api_tokens_ending.rs`, MC-01.6 (the switch) and AP-10.8's half in `v1_closed.rs`, MC-06.1 and MC-06.2 in `mcp_limit.rs`, MC-05.2 in `no_oauth.rs` and `mcp_door.rs`.
- Which test of part 9 holds what: MC-03.7 and AP-01.5 for `/mcp` in `mcp_rights.rs` (every place and level, a level, a role and a diagram that ended, an instance admin, a session's cookie alone and beside a token), MC-07.6 over every tool, MC-07.4's unknown argument and `-32603`, and MC-06.3's queue (ten imports of `/v1` first, with and without a token) in `mcp_bounds.rs`, MC-07.5 over every tool, answers and refusals, in `mcp_marks.rs`, MC-06.3's nested arguments, with and without a token, in `v1_deep_bodies.rs`. AP-01.5 for `/api` and `/v1` was in `v1_rights.rs` already.
- What `rmcp` answers by itself, and keeps: in plain text 405, 406 (an `Accept` without both types), 415, and 400 for a missing or broken `Host` and for two `Mcp-Session-Id` or `Last-Event-ID`; `-32602` for `tools/call` without a name or with `arguments` that are no object. It drops the parameters of `tools/list` when they have another form.
- Optional arguments have a list of types (`["string", "null"]`): both clients list and call such tools, and the suite checks the list against the schema of each revision (`wire-schema-valid`).
- Known of `rmcp` 3.17.1: it does not turn on `preserve_order` of `serde_json`, so the arguments of a schema are listed by name and not in the file's order. What this server does not offer (`subscriptions/listen` too) is an unknown method by its defaults, 404 in the newest revision.
- The next free migration number is 0028. The plan of `proposals-server` is in `docs/plans/archive/proposals-server/`.
- A test in a file of `databaseTestFiles` that opens no database stands in `TESTS_WITHOUT_A_DATABASE` (`crates/dbtablesketch-server/tests/common/test_database.rs`), else the `acceptance` job fails.
- `assistant-panel` (#1400) runs beside this task, in the editor and in the core's undo history.
- Left: nothing in this plan; the adviser merges and folds. Every criterion of Base has a test that names it, but for the Playwright half of MC-04.3.
- Local checks: format, lint and types of what changed, with the 5 known type errors for the WASM modules, which are not built in this worktree; `cargo check` of the changed test file and `cargo fmt --check`.
- Decisions: D1 to D37; D34 to D37 are part 10's.
- Files: the three new ones in `apps/web/tests/server/`, `api-token-steps.ts`, `scripts/ci/mcp-conformance-left-out.json`, `apps/web/package.json`, `bun.lock`, `tests/v1_deep_bodies.rs`, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts` and the docs 04, 08, 09 and 10.
- Open questions: none.
