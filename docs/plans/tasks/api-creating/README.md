# api-creating Making a diagram through /v1 (#210)

Task A4 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D29). After it a program with a `read_write` token sends SQL, DBML, a document or a patch and gets a stored diagram back, once also when it asks twice, and no input can stop the server. It is the first route of `/v1` that writes; proposals and MCP go the same way after it.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue api-creating part N from docs/plans/tasks/api-creating/README.md.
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
| Worktree | `worktrees/api-creating` | 2026-12-29 |
| Branch | `feat/api-creating` from `origin/develop` at `8025a20e`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#210] summary` | 2026-12-29 |
| Pull request | #1347 (draft; part 6 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #210 (AP-06), with #214 (AP-10), #209 (AP-05), #205 (AP-01), #213 (AP-09) and #204 (AL-03); part sub-issues #1341 to #1346 (label `part`) | 2026-12-29 |
| Criteria | AP-06.1 to AP-06.7, AP-10.5 to AP-10.7, and what waited for this route: AP-05.2, AP-09.3, AL-03.4, and AP-01.4's `insufficient_scope` on a real route (AP-01.4 itself is ticked after `proposals-server`) (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/api-creating`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#210] merge develop into feat/api-creating"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/api-creating/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A route of `/v1` has its line in `V1_ROUTE_RULES`, its audit kinds, its description in `openapi/v1.json` and its rights from the services `/api` calls; the Handoffs of `docs/plans/archive/api-tokens/` and of `api-reading` say how, and what a new Rust test has to know.
- What the app imports, the API imports: the core does the reading and the layout, and nothing of it is written a second time on the server.
- No message quotes the body beyond a field's name, an operation's number, a line and a column; what the core's message quotes of the input is left out or cut, and looked at for each kind.
- No page, text or doc says that a diagram can be changed through the API, or agents connected: only what works after this task. `docs/wiki/` stays as it is.
- A new Rust test file is named in `scripts/ci/server-tests-on-both-databases.ts`. A migration takes the next free number when it is merged, so look at develop again before the last part.
- Another task runs beside this one in the editor: leave `features/shell/`, `features/canvas-ui/` and `features/agent-tools/` of the app alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import-on-the-server.md` | opus | #1341 | One function that makes a document from SQL, DBML or a patch, and survives any input (AP-06.4's core half, AP-10.7's core half) |
| 2 | `part-02-sql-and-dbml.md` | opus | #1342 | `POST /v1/diagrams` with `ddl` or `dbml`, stored in the token's place (AP-06.1 to AP-06.5 for these two, AP-09.3, AP-01.4's scope) |
| 3 | `part-03-documents-and-patches.md` | opus | #1343 | `document` and `patch` (AP-06.1 to AP-06.5 whole, AP-05.2, AL-03.4) |
| 4 | `part-04-bounds.md` | opus | #1344 | Sizes, imports beside the requests, and inputs made to break it (AP-10.5, AP-10.6, AP-10.7, AP-06.7) |
| 5 | `part-05-asked-twice.md` | opus | #1345 | `Idempotency-Key` with its table in both databases (AP-06.6) |
| 6 | `part-06-whole-and-ready.md` | opus | #1346 | A script's day tested from end to end, the texts, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 The import, on the server (2026-12-29; its tests passed on Linux, Windows and PostgreSQL)
- [x] Part 2 SQL and DBML make a diagram (2026-12-29; its tests have not run yet, CI on its commit is open)
- [ ] Part 3 Documents and patches make one too
- [ ] Part 4 Bounds that keep the server up
- [ ] Part 5 Asked twice, made once
- [ ] Part 6 The whole way, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/api-creating`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): an import on the server is a short `Core` of its own, driven by the requests the app sends (`new`, `import.parse`, `import.apply`, `patch.apply`, `serialize`). Reason: the result is then the app's by construction, and `/mcp` and proposals run a patch the same way.
- D3 (2026-12-29, adviser): imports run on threads of their own with a stack of a fixed size, not on the blocking threads of the runtime. Reason: what a deep input needs of the stack differs by system (the Windows tests overflowed once), and a stack that overflows ends the whole process (AP-10.7).
- D4 (2026-12-29, adviser): the work goes on when the client hangs up: a task of the server does it and stores the diagram, and the request only waits for it. Reason: AP-06.7, and a key whose request was cut off must find its diagram.
- D5 (2026-12-29, adviser): the row of a key is written before the import begins, as running, and gets its diagram in the transaction that stores it. A row left running by a server that stopped is free again at the next start. Reason: two requests at the same moment must make one diagram, also on two connections of PostgreSQL.
- D6 (2026-12-29, part 1): without `dialect`, a DBML text gets the one its `database_type` names (IM-09.5), else MySQL. Reason: AP-06.3 asks for detection, while the app's own `#dbml=` link without `?driver=` reads every text as MySQL (`new-diagram-from-text.ts` always gives the parse a diagram dialect, which goes before the text's).
- D7 (2026-12-29, part 1): the core skips a statement with more than 100 brackets inside each other, and natively one with an expression of more than 10,000 words and signs, with a warning like any it cannot read. Reason: sqlparser limits its calls to 50 but not a chain (`1 + 1 + ...`), whose tree is dropped by recursion, so no fixed stack is enough for 10 MB of it. In WebAssembly the chain is left to CR-04.7, whose tests need one that crashes.
- D8 (2026-12-29, part 2): a body without an input, or with two, is one field error under the name `body` (`one_input_required`), and a field that is `null` counts as left out. Reason: no single field is at fault, as with `query` for a query string, and a script often sends `null` for what it does not have.
- D9 (2026-12-29, part 2): making a diagram through `/v1` writes no audit event. Reason: `POST /api/diagrams` writes none either, and there is no kind for it.

## Handoff

- Done: part 2. `POST /v1/diagrams` with `ddl` or `dbml`, `name` and `dialect` (`features/api/creating.rs`, row `CreateDiagram`, scope `read_write`) answers 201 with AP-03.1's fields, `warnings`, `skipped` and `Location`. `DiagramMakingService::make_and_store` (`features/diagram_making/service.rs`) makes and stores; `/mcp` can call it too. Part 1's function `make_diagram` is unchanged but for a line in `NoTables`: that of the first statement that could not be read.
- New codes: 422 `invalid_schema` with `line` and `column` when known (`AppError::InvalidSchema`, whose words are the server's own), 413 `schema_too_large`, and the field codes `one_input_required`, `ddl_invalid`, `dbml_invalid`, `name_invalid`, `dialect_invalid`. A name with a zero byte is refused, since PostgreSQL takes none.
- Not run yet, since no test runs on the laptop: `tests/v1_creating.rs` (AP-06.1 to AP-06.3, AP-06.5, AP-01.4), `tests/v1_bodies.rs` (AP-09.3), and the tests that send every route of the table, which now go through `example_request` in `tests/common/v1_requests.rs`. Ran: clippy over the server with all targets, `cargo fmt --check`, `bun run check` (only the five known errors about WASM modules that are not built here), `cargo clean`.
- CI: part 1's commit `a73e05f8` passed (59 of 60 check runs; `server e2e` had only its clean-up step left when part 2 was pushed). `deep_inputs.rs` takes 14.2 seconds on Windows in a debug build and no stack overflowed there. On part 2's commit CI is open: read it first.
- Sizes: the image was 21,950,083 bytes on `a73e05f8`, budget 23,750,000. That is not yet the size with the import: no route called it, so the linker left it out. Part 2's commit is the first that has it: read it in the `docker image` job (Image size) and write it here. Above the budget, make it small first, then raise it with the numbers.
- For a new route with a body: its example goes into `example_body` in `tests/common/v1_requests.rs`, else the tests over all routes fail. A schema of `openapi/v1.json` may name its own `additionalProperties`, which the tests then keep (used for `unknown_field`).
- For part 3: `CreateDiagramFields` in `creating.rs` gets `document` and `patch`, with their names in `FIELD_NAMES`, `ONE_INPUT_REQUIRED`'s message and `NewDiagram` in `openapi/v1.json`; until then both are `unknown_field`. `AppError::InvalidSchema` has no `op_index` yet, `making_error` drops the operation's number, and `assert_v1_answer` allows only `line` and `column` beside the code. `RefusalReason::NoDialect` answers `dialect_invalid`.
- For part 3: `make_diagram` takes operations as JSON already read, so `patch_input.rs` checks the version, size, depth and shape before it.
- For part 4: `schema_too_large` is answered, but by the core, after the import's thread has started and not before. A body over the limit still answers `body_too_large`, where AP-10.5 wants `diagram_too_large`: change `creating.rs`, `TooLargeError` in `openapi/v1.json` and `tests/v1_bodies.rs`. Nothing looks at the size of the document that was made, which can be over `DBTABLESKETCH_MAX_DIAGRAM_BYTES` when that is set low. When the client hangs up, the import goes on but its diagram is not stored (AP-06.7, D4).
- For part 4: a panic's message goes to the log through Rust's own hook and can quote the text it stopped at. Not tried: brackets up to sqlparser's 50 around something wrong, which it may read many times over (`maybe_parse` in `FROM ((((...`); measure the time.
- For the adviser: the app's `#dbml=` link ignores `database_type` (D6), a small fix of its own.
- Decisions: D1 to D9.
- Files: `creating.rs`, `diagram_making/service.rs`, `made_diagram.rs`, `route_rules.rs`, `routes.rs`, `error.rs`, `openapi/v1.json`, the tests above, `server-tests-on-both-databases.ts`, `09-core-interface.md`, `CHANGELOG.md`.
- Checked by the adviser on the commit, part 2's server code read whole on 2026-12-29: nothing to fix; its tests have not run yet.
- Left: parts 3 to 6.
- Open questions: none.
