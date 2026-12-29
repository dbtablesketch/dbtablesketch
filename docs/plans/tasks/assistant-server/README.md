# assistant-server The assistant on the server (#191)

Task B4 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D32). After it an admin can set a provider up, and one question of a person becomes requests to that provider, checked suggestions and a stream to the browser. The panel that asks is the task `assistant-panel`: until then nothing in the app shows that the assistant exists.

The work is nine parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue assistant-server part N from docs/plans/tasks/assistant-server/README.md.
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
| Worktree | `worktrees/assistant-server` | 2026-12-29 |
| Branch | `feat/assistant-server` from `origin/develop` at `90bc0025`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#191] summary` | 2026-12-29 |
| Pull request | #1366 (draft; part 9 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #191 (AI-01), with #193 (AI-03), #195 (AI-05), #196 (AI-06), #199 (AI-09) and #201 (AI-11); part sub-issues #1357 to #1365 (label `part`) | 2026-12-29 |
| Criteria | AI-01.1 to AI-01.3, AI-03.2, AI-05.1, AI-05.4, AI-06.1, AI-06.3 to AI-06.5, AI-09.2, AI-11.1 to AI-11.3, AI-11.5, AI-11.7 to AI-11.9. The server's half of AI-01.4 to AI-01.6, AI-03.3 to AI-03.6, AI-11.4 and AI-11.6 is tested here, and they are ticked after `assistant-panel`; AI-06.2 is ticked once a proposal is in its test's data (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/assistant-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#191] merge develop into feat/assistant-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. Leave the test files out of local builds too (owner, 2026-12-30): `cargo clippy` without `--all-targets`, since CI lints the tests, once near the end of the part, and never beside another `cargo` or type check run, also one of another worktree. `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/assistant-server/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing here needs the network or a key: the fake provider runs inside the test (AI-11.9). What it answers is copied from the providers' documentation, read on the day with `curl`, with the address and the date in the fixture's comment. Do not write a field from memory.
- No message of a person, no answer, no suggestion, no key and no text of the provider is in a log line, at `trace` either, or in an error the browser gets.
- The core judges a patch: `patch.review` runs it, gives the ids and the lists. The model's answer is input like any other.
- The section of the settings page is in no page of the app until `assistant-panel`: it is built and shown in the design preview only. No text for users, no changelog line and no doc says that there is an assistant.
- A new Rust test file is named in `scripts/ci/server-tests-on-both-databases.ts`. A migration takes the next free number when it is merged, so look at develop again before the last part.
- Another task runs beside this one on the server (`/v1` and proposals): leave `features/api/`, `features/proposals/` and `features/diagram_making/` alone but for calling them.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-settings.md` | opus | #1357 | The table, `GET` and `PUT /api/instance/assistant`, the variables (AI-01.1's and AI-01.2's Rust half, AI-01.3) |
| 2 | `part-02-port-and-openai-compatible.md` | opus | #1358 | `AssistantProvider`, the fake provider, and the adapter for Chat Completions (AI-11.2 and AI-11.9 for this kind) |
| 3 | `part-03-anthropic-and-failures.md` | opus | #1359 | The adapter for the Messages API, one shared set of tests, and the codes of AI-11.3 (AI-11.9, AI-11.3's table) |
| 4 | `part-04-test-request-and-section.md` | opus | #1360 | The test route with its six steps, and the settings section in the design preview (AI-11.1, AI-01.1's page) |
| 5 | `part-05-what-is-sent.md` | opus | #1361 | The request's texts: instructions, contract, schema, marks and bounds (AI-06.1, AI-06.3, AI-06.4) |
| 6 | `part-06-tools-and-checks.md` | opus | #1362 | The tools, the parts of a suggestion and the tries (AI-03.2, AI-03.3, AI-03.6, AI-05.1, AI-05.4, AI-06.5) |
| 7 | `part-07-one-question.md` | opus | #1363 | `POST /api/diagrams/{diagram_id}/assistant/answers` with its stream, rights and times (AI-01.4 to AI-01.6 and AI-11.4 on the server, AI-11.5, AI-11.7) |
| 8 | `part-08-long-answers-and-counts.md` | opus | #1364 | Cut-off answers, many parts, messages a day and the numbers of 30 days (AI-03.4 to AI-03.6 and AI-11.6 on the server, AI-11.8) |
| 9 | `part-09-kept-private-and-ready.md` | opus | #1365 | The privacy tests, the script for a real provider, the docs, and the pull request ready (AI-06.2, AI-09.2) |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 The provider's settings (2026-12-30; CI on the commit still open)
- [x] Part 2 The provider port, and the first kind (2026-12-30; CI on the commit still open)
- [x] Part 3 The second kind, and every failure (2026-12-30; CI on the commit still open)
- [ ] Part 4 Send a test request, and the section
- [ ] Part 5 What the model gets
- [ ] Part 6 Four tools, and suggestions that were checked
- [ ] Part 7 One question, from the browser and back
- [ ] Part 8 Long answers, limits and numbers
- [ ] Part 9 Nothing kept, nothing told, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/assistant-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the answer goes to the browser as `text/event-stream` over the `POST` itself, read with `fetch`. Reason: a sign of life is a comment line there, every proxy knows the type, and the live socket stays what it is, the order of a diagram's changes.
- D3 (2026-12-29, adviser): the server keeps nothing between two questions: the browser sends the chat's messages and the parts so far each time, and the server reads them as input that anybody could have written. Reason: AI-09.2, and a restart loses nothing.
- D4 (2026-12-29, adviser): the marks around a diagram's texts, the bound of 48,000 characters and the names in place of a schema that is too long are the core's, made by `webmcp`: the options `mark`, `tables` and `with_ids` of the export `markdown_ai` (`crates/dbtablesketch-core/src/export/agent_text.rs`). The server calls them and writes nothing of it again; what a chat needs beyond them is added there.
- D5 (2026-12-29, adviser): the two adapters use `hyper` with `rustls`, as the update check does; no crate of a provider is added. Reason: a redirect is then never followed, and the image stays small.
- D6 (2026-12-29, adviser): `assistant_settings` is a table of its own and not rows of the instance settings. Reason: the last failure is written by the server while an admin edits.
- D7 (2026-12-30, part 1): giving `DBTABLESKETCH_ASSISTANT_ADDRESS` turns the assistant on, as the mail server's host does, and a given key takes kind and address from the environment too. `config.example.toml` and `--help` name the variables although the rules say that no doc does. Reason: AI-01.3 needs them and SV-01.7's test wants every setting there; the wiki stays without them.
- D8 (2026-12-30, part 1): an address is stored as the URL parser writes it, without a `/` at its end, so the same address written another way asks for no key. The audit events name the fields and show no value, also not the address or the model. Reason: AI-01.1, and SV-12.3 (hidden when in doubt).
- D9 (2026-12-30, adviser, for the owner's D37 and AI-13): the provider (kind, address, model, key, bounds) is a value of each question, `AskedProvider`. The port and everything that asks takes it; only the place that begins a question calls `working_settings`, and no adapter, loop or tool reads the instance's settings or holds a client with a key in it. It holds for parts 2 to 8. Reason: later a person can use a key of their own.
- D10 (2026-12-30, part 2): the first kind sends `max_completion_tokens` and never `max_tokens`, and not `store`. Reason: OpenAI's reasoning models refuse `max_tokens`, and OpenAI, Ollama, llama.cpp and vLLM all know the other. A server that knows only `max_tokens` keeps its own limit. Without `store` OpenAI goes by the setting of the admin's own project, which stores nothing on a new one.
- D11 (2026-12-30, part 2): each request has a connection of its own, made with `tokio-rustls` and `tower-service`, which were in the tree already, and not hyper's pooled client. Reason: a failure to connect and a refused certificate are told apart (the test route needs both steps), the 10 seconds hold for the handshake too, and no request is ever sent twice.
- D12 (2026-12-30, part 3): the port carries a turn in the provider's own form: `AnswerEvent::Turn(AnsweredTurn)` comes before the end when the answer has thinking in it, and goes back as `answered_turn` of `AssistantMessage::Model`. Reason: the Messages API requires every thinking block of a turn back, unchanged, with the results of its tools, and current models think without being asked. It lives as long as one question: it is not stored, not logged (its `Debug` shows nothing) and not sent to the browser. An earlier question's turns go without it, which the API allows.
- D13 (2026-12-30, part 3): the second kind sends `anthropic-version: 2026-10-21`, the newest, and its address ends in `/v1` as for the first kind, so the path added is `/messages`. No reasoning effort and no `thinking` field is sent, since which values are taken differs by model.
- D14 (2026-12-30, part 3): a connection that broke and an answer that is not one of this API are `assistant_unreachable`, and an error inside a stream that nobody knows is `assistant_busy`. All eight answer 502. The Messages API gives 400 without a code when a spend limit that the organization set itself is reached; only its text says so, which is not read, so that is `assistant_request_refused`.
- D15 (2026-12-30, part 3): the last failure keeps the code of AI-11.3 and the provider's status, not the provider's own code. Reason: each failure has the first, also one without an answer.

## Handoff

- Done: part 3. The adapter for the Messages API, one list of tests for both kinds, the eight failures of AI-11.3 with code and sentence, and the last failure stored and answered as `last_failure` (`at`, `status`, `code`, or null) by `GET` and `PUT /api/instance/assistant`. Nothing in the app asks yet: no route and no adapter in `AppState`.
- Changed from part 2: the loop that puts an answer together is in `coming_answer.rs` (`AnswerInParts`, `EventReader`), used by both adapters; `post_for_events` takes a list of headers, and `secret_header` makes the one with the key; `refusal` reads `details.error_code` too.
- Checked on the laptop: `cargo fmt --check` and `cargo clippy` of the server without a warning (without the test files, as the rules say); prettier and eslint. `bun run check` stops at the typecheck of `apps/web`, as in parts 1 and 2: the generated `wasm-modules` are not built in this worktree (5 missing modules, nothing else).
- Not run and not even compiled yet, CI does both: `tests/assistant_providers.rs` (rewritten: 15 tests over both kinds, 5 of Chat Completions alone), `tests/assistant_messages_api.rs`, `tests/assistant_failures.rs`, the new test in `tests/assistant_settings.rs`, and the two answers changed there.
- CI: open on part 3's commit. When it was pushed, part 2's commit (`7262dba1`) had 19 checks passed and none failed; its Rust, PostgreSQL and end-to-end jobs were still queued and the push cancelled them, so the tests of parts 1 and 2 run for the first time on part 3's commit too. Part 4 begins with the check runs of that commit.
- Image: 22,065,145 bytes before part 2 (budget 23,750,000). The `docker image` job had finished on neither part 2's nor part 3's commit; part 4 writes the size here. No crate was added to the tree.
- Checked by the adviser on the commit, the table of failures, the second adapter and its handoff were read; nothing to fix
- Left: parts 4 to 9.
- For part 4: ask through `ProviderOfEachKind::new(ProviderHttpClient::new(user_agent(&running_build())))` in `infrastructure/assistant_providers/mod.rs`, which picks the adapter by the kind; `AppState` has no field for it yet. `AskedProvider::of_instance(&settings)` makes the value from `working_settings`; the steps `connect` and `tls` are `FailureKind::NotConnected` (with `Redirected`) and `TlsRefused`. `AssistantFailure::of(&failure)` gives the code, `AssistantSettingsService::keep_failure(failure, status)` stores it. `AppError::Assistant` has no step: `assistant_failed` is an error of its own. The names in the body are those of `features/assistant/dto.rs`; `problem` is `address_required`, `model_required`, `key_required` (enter the key again) or null. For the second kind the address must end in `/v1`: without it the provider answers 404, which reads as a missing model, so the section should show an example. `apps/web/src/lib/features/audit/describe-audit-event.ts` has no names for the settings `assistant.*` yet and shows their keys.
- For part 5: `cache_control` is after the whole of `instructions`, and covers the tools too. So the instructions hold only what is the same in every request (instructions and contract), and the diagram goes into a message.
- For parts 6 and 7: put the `AnsweredTurn` of an answer into the `AssistantMessage::Model` that goes back with the results, and keep instructions, tools and earlier messages the same within one question; otherwise the Messages API refuses the turn. A call comes as soon as it is whole, so parts of a suggestion can be shown early. After `CutOff` or a failure only whole calls came. In a finished answer the arguments of a call may be broken JSON: the loop tells the model. `AnswerEnd::Declined` is `AssistantFailure::Declined`. Only `AssistantFailure::Busy` is tried again; `ProviderFailure::retry_after` has the wait. The client gives up after 10 seconds without a connection and 120 without a byte; the 10 minutes and 20 requests are the loop's. Dropping the stream closes the connection. In the fake provider `then_hold` and `release` hold the second half, `hang_up` waits for a closed connection, and `questions` has every request; `AnswerWriter` in `tests/common/provider_answers.rs` writes an answer in the events of either kind.
- For part 9: `api-creating` merges first and has a 0025 too, so `0025_assistant.sql` becomes 0026 when develop is brought in.
- Decisions: D1 to D15.
- Files: `crates/dbtablesketch-server/src/infrastructure/assistant_providers/` (`anthropic.rs`, `coming_answer.rs`, `openai_compatible.rs`, `http_client.rs`, `mod.rs`), `crates/dbtablesketch-server/src/features/assistant/` (`failure.rs`, `provider.rs`, `repository.rs`, `service.rs`, `dto.rs`), `crates/dbtablesketch-server/src/infrastructure/db/assistant_sql.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/assistant_*.rs`, `crates/dbtablesketch-server/tests/common/provider_answers.rs`, `provider_questions.rs` and `fake_assistant_provider.rs`.
- Open questions: none.
