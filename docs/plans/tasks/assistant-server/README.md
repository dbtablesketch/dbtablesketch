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
- [x] Part 4 Send a test request, and the section (2026-12-30; CI on the commit still open)
- [x] Part 5 What the model gets (2026-12-30; CI on the commit still open)
- [x] Part 6 Four tools, and suggestions that were checked (2026-12-30; CI on the commit still open)
- [x] Part 7 One question, from the browser and back (2026-12-30; CI on the commit still open)
- [x] Part 8 Long answers, limits and numbers (2026-12-30; CI on the commit still open)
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
- D16 (2026-12-30, part 4): the test request works while the assistant is off, with the saved settings, and is refused with 422 only when they cannot work. Reason: an admin finds out before anybody else whether the provider will do. It is stored nowhere: `last_failure` is of questions, and the admin who tests sees the answer.
- D17 (2026-12-30, part 4): the six steps hold every failure. No credit is `sign_in`; a time that ran out, a busy provider, a refused request and a refusal of the model are `model`; an answer that is not one of this API is `connect`; a length the provider itself refuses (413, `context_length_exceeded`, `request_too_large`) is `context`; an answer cut off before the call is `tools`. The answer has `step`, `status` and `provider_code`, and a sentence for the admin.
- D18 (2026-12-30, part 4): the model is told to call the tool with `unknown` when it cannot see the word. Reason: a model that lost the beginning would else call nothing, which reads as `tools`.
- D19 (2026-12-30, part 4): the section can forget the saved key (`key: null`), for a change to a provider that asks for none.
- D20 (2026-12-30, part 4): "no build for users has the section" is tested on the builds without the design preview, the static and the server one (`scripts/design-preview-flag.test.ts`); a beta has the preview's pages, as for every section before.
- D21 (2026-12-30, part 5): the diagram stands in the last message, before the person's words, and in no earlier one. Instructions and contract are the same in every request. Reason: what a provider keeps of the beginning of a request stays right, and an old state of the diagram is never beside the new one.
- D22 (2026-12-30, part 5): the browser names the selected tables by their ids; one the diagram does not have is passed over. The model gets their names between marks too, since people typed them, each as `read_tables` can take it (`public.users` when another schema has a `users`).
- D23 (2026-12-30, part 5): when the schema is too long and the selected tables together are too, these come as their names as well, and the model reads them with `read_tables`. Reason: no part is longer than 48,000 characters, and nothing is cut in the middle.
- D24 (2026-12-30, part 5): the model gets the contract's `$defs/proposal` with the definitions it needs, 41,108 characters of 46,907, so nothing had to be said shorter. It still has the `layout.*` operations and positions, which a proposal may hold; the instructions tell the model to use none.
- D25 (2026-12-30, part 5): messages of one author in a row are sent as one, blank ones are left out, and a chat never begins with an answer. Reason: some model servers refuse two turns in a row from one author, which a chat has after a question that got no answer.
- D26 (2026-12-30, part 5): the server does not wait for a revision. A batch is stored before it is confirmed, so the document always has what the editor names; an older one answers 409 `revision_conflict`.
- D27 (2026-12-30, part 6): every part runs with all parts before it from the stored document on, with the ids the model wrote, and the ids are given once at the end, when the whole suggestion runs with `gives_ids`. Reason: the model can go on naming what it made, no id has to be exchanged between parts, and what is new is placed as one block.
- D28 (2026-12-30, part 6): "3 times in one answer" counts turns of the model: all parts that fail in one turn go back together and are one try. What failed in the last turn with a part counts as left out unless a later turn has a part again. From the fourth turn with a failure on a part is left out for good. Reason: when the first of several parts fails, those that build on it fail too.
- D29 (2026-12-30, part 6): a part that changes nothing is refused, as PR-01.2 does it, and parts that take each other back are no suggestion.
- D30 (2026-12-30, part 6): a finding that names a table the diagram does not have is kept with that name, and the model is told not to send it again (AI-04.3 shows it to the person). A layout with an unknown name is refused. `suggest_layout` takes groups too (AI-06.7), and without names it is the whole diagram.
- D31 (2026-12-30, part 7): the stream begins before the provider is asked, so every failure of the provider is an event `failed` in a 200, and only what is refused before has a status. Reason: signs of life have to run while the provider is silent.
- D32 (2026-12-30, part 7): `ended` is always the last event, after `cut_off` or `failed` too; a stream without it broke off, as when the server stops. The suggestion and what was left out come before them, so complete parts stay. Who lost the session or the level meanwhile gets no suggestion.
- D33 (2026-12-30, part 7): 20 requests without an end are `assistant_timeout`, as 10 minutes are, and the second try of a busy provider is one of the 20. It is tried once in a question, also when an earlier request only read tables.
- D34 (2026-12-30, part 7): while the assistant is off the route's 404 has the message of a path nobody has. The question's host is compared with its port (`ProviderServer::host`), and a field the route does not know is `invalid_json`.
- D35 (2026-12-30, part 7): the state has a `timer`, on which the 10 minutes, the signs of life and the pause before the second try run, so a test moves them. The 10 and 120 seconds stay in the provider's client, on tokio's time.
- D36 (2026-12-30, part 7): the events wait in memory without a bound of their own, so a browser that reads slowly holds no place; what one answer can hold is bounded by its requests, its tokens and the 10 MB of a suggestion. A place is free before `ended` is sent.
- D37 (2026-12-30, part 7): the review of a part runs in a task that keeps its import place, since an answer can be given up at any moment and the review's thread goes on.
- D38 (2026-12-30, part 8): Continue sends the operations of the suggestion back as `suggested_ops`. They run again as one part before all others, and what does not fit is 422 `invalid_fields` with the field's code `suggestion_does_not_fit`, before the provider is asked. Reason: the server keeps nothing between two questions, and a suggestion for another state of the diagram is no base to go on from.
- D39 (2026-12-30, part 8): a model that goes on gets the diagram with the kept changes in it, not a list of operations, and `read_tables` reads that one too. Reason: it has the ids it needs, and the bound of 48,000 characters and the marks hold as for every schema. Findings and layouts still go by the stored diagram, since the ids of new tables are given at the end.
- D40 (2026-12-30, part 8): a message belongs to the day on which it was asked. It is judged before the place is taken and counted with the first thing shown, in one statement with the limit in it. Who lost their last message to another server meanwhile gets `failed` with `assistant_limit_reached` and nothing of the answer.
- D41 (2026-12-30, part 8): tokens are added for each request that tells them, also when its message never counts, since they were paid for. One request adds at most 4,294,967,295 of each. A failed write of them is a warning in the log and the answer goes on.
- D42 (2026-12-30, part 8): the 30 days are today and the 29 days before it. The admin's `GET` and `PUT` have them as `last_30_days`, and the clean-up deletes what is older once a day.
- D43 (2026-12-30, part 8): the whole preparation of a question runs in a task that keeps the person's place (`AnswerPlace::keep_for`), so who asks and goes away again and again has one at a time.

## Handoff

- Done: part 8. Continue (`suggested_ops`, `SuggestionSoFar::begin_with`, `QuestionTools::go_on_after`), messages a day and the numbers of 30 days (`usage.rs`, `daily_clean_up.rs`), and the place that stays taken while a question is prepared (`AnswerPlace::keep_for`). The section shows the numbers below the last failure. `docs/plans/13-assistant-answers.md` has Continue, the new refusals and `messages_left`.
- Checked on the laptop: `cargo check` and `cargo clippy` without a warning, `cargo fmt --check`, and `bun run check` but for the five known errors of `apps/web` (generated modules of `src/lib/core/wasm-modules/` that are not built in this worktree).
- Not run and not compiled yet, CI does both: `tests/assistant_long_answers.rs` (7 tests), `tests/assistant_usage.rs` (6 tests), a unit test in `open_answers.rs` and one in `usage.rs`, the changed lines in `tests/assistant_settings.rs`, `tests/assistant_bounds.rs` (the body over the limit has 13 MiB now) and `tests/assistant_requests.rs`, `assistant-settings-client.test.ts`, and the last test of `assistant-settings-preview.spec.ts`.
- CI on `b6abc220` (part 7): the Rust tests did not compile, since the fake state in `tests/common/mod.rs` had no `timer` and no `open_answers`. Fixed first in a commit of its own (`9f3450eb`). So no test of part 7 has run yet either: `assistant_answers.rs` (11 tests), `assistant_bounds.rs` (8), the one of SIGTERM in `binary.rs`, the two in `open_answers.rs` and the route tables run for the first time with part 8's commit.
- CI on the commit of part 8 is open: part 9 begins with its check runs.
- Checked by the adviser on 2026-12-30: the commits, the daily count, Continue, the kept place and the numbers were read; no test of parts 7 and 8 has run yet.
- Left: part 9.
- For the merge with `proposals-server`: `table.duplicate` copies sample rows, so a small patch can make a huge document in the review, before `suggest_changes` counts tables or bytes. That task bounds it in one place for every sent patch; there is no bound here, and a test has to prove it for a suggestion too. Since part 8 a person can send such an operation themselves in `suggested_ops`; it goes through the same review.
- For part 9: AI-06.2 looks for the diagram's own id too, which no text has; the golden test checks it for a small diagram. `suggested_ops` belongs into the privacy tests, as something a person sends. The migration is `0026_assistant.sql`, and `proposals-server` has a 0026 of its own: who merges second takes the next number; look at develop again before the last part. #1385 gives the Rust tests a job `rust tests (SQLite)` and splits `server e2e` once it has merged. The license becomes Apache-2.0 (#1389): no code from a GPL or AGPL project, and no such dependency.
- For tests: `AskingServer` in `tests/common/assistant_answers.rs` is one running server with the assistant on, a `FakeAssistantProvider` and a `ClockTimer`; `owner_asks()` gives the open stream, `next_event()` and `rest()` read it, and dropping it is a browser that goes away. Its days go by `server.live.server.clock`. `SharingServer` asks `WordReadingProvider`, so no test of it needs the network. In the fake provider `then_hold` and `release` hold the second half, `hang_up` waits for a closed connection, `filling_in` puts something of the request into the answer, and `questions` has every request; `AnswerWriter` writes an answer in the events of either kind. A test in a database test file that opens none is named in `TESTS_WITHOUT_A_DATABASE`.
- For the task `assistant-panel`: read `docs/plans/13-assistant-answers.md`, Continue too: once a suggestion was applied, Continue goes without `suggested_ops`. No route tells the browser yet whether the assistant is on, its host, its model and how many messages are left before the first question (AI-01.4, AI-01.6, AI-11.6). `/settings/instance` shows the section with `AssistantSettingsClient`; then `previewOnlyText` leaves `scripts/design-preview-flag.ts`. `apps/web/src/lib/features/audit/describe-audit-event.ts` has no names for the settings `assistant.*` yet and shows their keys; the names would bring the section's texts into the app, so they wait for that task too. The wiki's configuration page gets the assistant's settings then, and `settingsWithoutTheirFeature` leaves its test.
- Image: 22,073,253 bytes on `d448de8e`, after part 3 (budget 23,750,000). Parts 4 to 8 add no crate; part 5 adds a text of about 4,600 characters.
- Decisions: D1 to D43.
- Files: `crates/dbtablesketch-server/src/features/assistant/` (`usage.rs`, `daily_clean_up.rs`, `answering.rs`, `suggestion.rs`, `tools.rs`, `question.rs`, `open_answers.rs`, `dto.rs`, `service.rs`, `routes.rs`), `crates/dbtablesketch-server/src/` (`error.rs`, `state.rs`, `main.rs`, `infrastructure/db/`), `crates/dbtablesketch-server/tests/` (`assistant_long_answers.rs`, `assistant_usage.rs`), `apps/web/src/lib/features/assistant-settings/assistant-section.svelte`, `apps/web/src/lib/server-api/assistant-settings-client.ts`, `docs/plans/13-assistant-answers.md`.
- Open questions: none.
