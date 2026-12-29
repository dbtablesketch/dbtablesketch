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
- [x] Part 1 The import, on the server (2026-12-29; its tests have not run yet, CI on its commit is open)
- [ ] Part 2 SQL and DBML make a diagram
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

## Handoff

- Done: part 1. `make_diagram(input, name, dialect, clock)` in `crates/dbtablesketch-server/src/features/diagram_making/` gives a `MadeDiagram` (document, dialect, counts, warnings, skipped) or a `MakingError`: `Refused` (reason, message, line, column, `operation_index`) or `Failed` (an `AppError`). It is the only way in, and always runs on a thread of its own with 64 MiB of stack; a panic there is the error of the one request.
- Not run yet, since no test runs on the laptop: all of `tests/diagram_making.rs` (AP-06.4), `tests/deep_inputs.rs` (AP-10.7), the tests in `import_thread.rs` and in the core's `statement_depth.rs`, and `sql_import_counts.rs`, whose counts moved to `tests/common/sql_fixture_counts.rs`, which the server's test reads too. Ran: clippy over the core and the server with all targets, `cargo fmt`, prettier, eslint, the typecheck (only the five known errors about WASM modules that are not built here), `cargo clean`.
- CI: on `eb8ea546` (the start) nothing had failed, but many jobs were still queued. On part 1's commit it is open: read it first. `deep_inputs.rs` is the one to look at, also for its time in a debug build on Windows.
- Sizes: the image was 21,948,844 bytes on `9fa3a3cc` (api-reading), budget 23,750,000. The size with the `import` feature is not known yet: read it in the `docker image` job of part 1's commit and write it here. The binary alone is not measured on a pull request.
- For part 2: `message` of a refusal is the core's own and can quote the input, so do not send it as it is; `line` and `column` are safe. `warnings` and `skipped` are the import log's and quote names and statements on purpose (AP-06.5). `SkippedStatement` has `statement`, where the answer promises `message`.
- For part 2: the name is not checked in `make_diagram`; check it before. A name the core refuses for a patch would be a 500.
- For part 3: `DiagramInput::Patch` takes the operations as JSON already read, so `patch_input.rs` checks the version, size, depth and shape before it. `serde_json` refuses 100,000 levels itself (tested).
- For part 4: a panic's message goes to the log through Rust's own hook and can quote the text it stopped at. Not tried: brackets up to sqlparser's 50 around something wrong, which it may read many times over (`maybe_parse` in `FROM ((((...`); measure the time.
- For the adviser: the app's `#dbml=` link ignores `database_type` (D6), a small fix of its own.
- Decisions: D1 to D7.
- Files: `diagram_making/` (`mod.rs`, `made_diagram.rs`, `import_thread.rs`), `import/sql/statement_depth.rs`, `sql_parse.rs`, `token_reader.rs`, the server's `Cargo.toml`, the tests above, `server-tests-on-both-databases.ts`, `09-core-interface.md`, `10-architecture.md`.
- Checked by the adviser on the commit, part 1's code read whole on 2026-12-29: nothing to fix; its tests have not run yet.
- Left: parts 2 to 6.
- Open questions: none.
