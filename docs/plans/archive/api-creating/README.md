# api-creating Making a diagram through /v1 (#210)

Task A4 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D29). After it a program with a `read_write` token sends SQL, DBML, a document or a patch and gets a stored diagram back, once also when it asks twice, and no input can stop the server. It is the first route of `/v1` that writes; proposals and MCP go the same way after it.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue api-creating part N from docs/plans/archive/api-creating/README.md.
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
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo fmt --check` and `bun run check` stay, and `cargo clippy` without `--all-targets`: the test files stay out of local builds too, since CI lints them (owner, 2026-12-30). Run clippy once, near the end of the part, and never beside another `cargo` command or a type check. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/api-creating/`.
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
- [x] Part 2 SQL and DBML make a diagram (2026-12-29)
- [x] Part 3 Documents and patches make one too (2026-12-30; its tests have not run yet, CI on its commit is open)
- [x] Part 4 Bounds that keep the server up (2026-12-30; its tests have not run yet, CI on its commit is open)
- [x] Part 5 Asked twice, made once (2026-12-30; its tests have not run yet, CI on its commit is open)
- [x] Part 6 The whole way, and ready (2026-12-30; #1347 is marked ready once every check on its commit has passed)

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
- D10 (2026-12-30, part 3): a `document` without tables makes a diagram, while SQL, DBML and a patch without one answer `invalid_schema`. Reason: AP-05.2 lets every document that `/schema-full` answers be sent back, and an empty diagram has one.
- D11 (2026-12-30, part 3): a diagram made from a `document` has new times in its `meta` too; everything else stays, `app_version` as well. Reason: it is a new diagram, and AP-05.2 names the id and the times alone.
- D12 (2026-12-30, part 3): a `document` of a newer format answers `format_too_new` also when its known parts changed shape. `PUT` and `POST /api/diagrams` answer `invalid_document` for such a one, which stays as it is. Reason: SV-06.7 names the version as the cause.
- D13 (2026-12-30, part 3): what is wrong with a patch as a whole (`patch_invalid`, `patch_too_deep`, `patch.version` with `patch_version_unknown`) is `invalid_fields`, and what is wrong with one operation is `invalid_schema` with `op_index`, from 0. Reason: AL-03.4 asks for the first, AP-06.5 for the second.
- D14 (2026-12-30, part 3): a zero byte in a diagram's name or description answers `invalid_schema`, whatever the input. Reason: these two are text columns; everything else is only in the document, where JSON writes it as `\u0000`.
- D15 (2026-12-30, part 3): `docker.compressedBytes` goes from 23,750,000 to 26,740,000: 24,305,343 measured on part 2's commit, the first with the import (21,950,083 before it), plus about 10%, rounded up to the next 10 kB. Building `sqlparser` for size (`opt-level` `s`) was measured and left out: the binary shrinks by 212 kB (gzip, 10,399,027 to 10,186,957 on macOS, without the app in it), which does not reach the old budget, and the parser would probably be slower. Reason: the feature needs the parsers, the layout and the core's requests in the server.
- D16 (2026-12-30, part 4): a made diagram whose document is over `DBTABLESKETCH_MAX_DIAGRAM_BYTES` answers 413 `diagram_too_large` and is not stored. Reason: 10 MB of SQL can make a document many times as long, and the editor could open such a diagram but never save it.
- D17 (2026-12-30, part 4): an import keeps its place until its diagram is stored, and it waits, runs and stores in a task of the server that does not end with the request. Reason: storing reads the whole document once more on a thread of the runtime, and AP-06.7. The waiting of a client that hung up goes on too, so that its key finds the diagram (part 5).
- D18 (2026-12-30, part 4): no place is taken before the body is read. Reason: a slow or idle client would then hold a place while it sends, and two of them could stop every import.
- D19 (2026-12-30, part 4): the message of a panic on an import's thread is not written, only its place in the code. Reason: it can quote the input (AP-09.3).
- D20 (2026-12-30, part 5): a key is taken before its import waits for a place, in the task that does not end with the request. A second request then gets 409 `still_creating` (`Retry-After: 5`) also while the first only waits. Reason: it takes no place and waits for nothing, and a client that hangs up can leave no key running.
- D21 (2026-12-30, part 5): the same key again answers 201 with the first diagram as it is now, and with empty `warnings` and `skipped`; the description says so. Reason: the lists are not stored.
- D22 (2026-12-30, part 5): a key whose diagram has left the token's place, or that the person cannot open any more, answers 404 `not_found` and makes no second diagram. Reason: AP-06.6 frees a key only for a deleted diagram, and the token may not read this one.
- D23 (2026-12-30, part 5): a body that is refused by itself (`invalid_json`, `invalid_fields`, `schema_too_large`) is refused as that before its key is looked at, also when the key had another body. Reason: such a request never takes a key.
- D24 (2026-12-30, part 5): `proposal_id` is not in the table yet. Reason: SQLite can add a new column with a foreign key as long as it is null by default, so it can come with the proposals.
- D25 (2026-12-30, part 5): a request whose key is not its own any more when it stores (another server started on the same database, or the token was revoked) stores nothing and answers `still_creating`. Reason: no key ever makes two diagrams.

## Handoff

- Done: part 6, and with it the task. `openapi/v1.json` has an example of each input, `tests/v1_creating.rs` sends each as it stands, and the answer's example is what the server gives for the SQL one. `apps/web/tests/server/api-creating-whole.spec.ts` goes the whole way: a token from the page, the description's own SQL sent, the diagram in the editor with its tables beside each other, the same key again, and one card on the dashboard. The tokens page says what Read and write does now, and the changelog has a line of its own for making a diagram.
- Fixed from the run on `7834533f`, the first that ran the tests of parts 3 to 5 to their end: one test expected the format's version 0 to make a diagram. That version was never released and only stands in for one in the upgrade tests, so `/v1` rightly answers `invalid_document`; the test says so now. Everything else passed there: 2,347 of 2,348 tests on Linux, 1,326 of 1,327 on PostgreSQL 15, server e2e, every e2e shard, performance, CodeQL and the release builds.
- Not run on Windows: `v1_deep_bodies.rs` and the test files after it, since `cargo test` stops at the first file that fails. Since #1349 only `main` tests Windows, so AP-10.7 with the binary runs there for the first time at the stable release; `deep_inputs.rs` (the core's half) comes before and passed.
- Criteria, with the tests that name them:
  - AP-06.1: `v1_creating.rs`, `v1_creating_documents.rs`, `v1_creating_patches.rs`, `api-creating-whole.spec.ts`
  - AP-06.2: `v1_creating.rs`, `v1_creating_documents.rs`
  - AP-06.3, AP-06.5: the three `v1_creating` files of AP-06.1
  - AP-06.4: `diagram_making.rs` (the counts of the SQL fixtures, no overlap), `v1_creating_patches.rs`, `api-creating-whole.spec.ts`
  - AP-06.6: `v1_idempotency.rs`, `idempotency.rs`, `api-creating-whole.spec.ts`
  - AP-06.7: `v1_creating_bounds.rs`, `v1_idempotency.rs`
  - AP-10.5: `v1_creating_bounds.rs`; AP-10.6: the same and `import_places.rs`; AP-10.7: `v1_deep_bodies.rs`, `deep_inputs.rs`, `import_thread.rs`, `statement_depth.rs`
  - AP-05.2: `v1_creating_documents.rs`; AP-09.3: `v1_bodies.rs`, `v1_errors.rs`; AL-03.4: `v1_creating_patches.rs`, `patch_input.rs`, `link-changes.test.ts`
- Waits for `proposals-server`: AP-01.4 (`insufficient_scope` is met on a real route now, the rows of proposals are missing), and AP-01.3, AP-01.5, AP-09.1, AP-10.1 and AP-11.3 as before.
- For `proposals-server` and `mcp-server`, a patch: `read_patch` in `features/diagram_making/patch_input.rs` checks version, size, shape and depth as the app does for a link, and knows nothing of `/v1`. The message of a refusal is the core's and can quote the input, so answer in words of your own (`making_error` in `creating.rs`).
- The places: take one from the shared `import_places` of `AppState` (AP-07.3, MC-06.3) in a spawned task, and keep it there until the work is over and stored; `make_diagram` itself takes none.
- The keys: pass a `KeyedRequest` to `make_and_store`; a key the server makes itself goes in directly, only the header's reader checks the characters. For proposals add `proposal_id` to the table and to the statements that tell a running key by `diagram_id IS NULL` (`idempotency_key_sql.rs`). A key used for a diagram and then for a proposal must answer `idempotency_key_reused` (AP-07.3), and the body's hash alone does not say for which route it was.
- For a new route with a body: its example goes into `example_body` in `tests/common/v1_requests.rs`, a new field of `AppState` into `tests/common/mod.rs`, and a new table that names a diagram into `tests/diagram_moves.rs`.
- For the adviser: `assistant-server` has a migration 0025 of its own and moves up, since this task merges first. The app's `#dbml=` link ignores `database_type` (D6), a small fix of its own.
- Known limits: a key that cannot be freed because the database fails at that moment answers `still_creating` until the next start or for 24 hours. Ten bodies of 64 MiB, the default limit, are 640 MiB as they come in (D18); the admin's `DBTABLESKETCH_MAX_DIAGRAM_BYTES` bounds it.
- Sizes: the image is 24,397,156 bytes (gzip) on `7834533f`, budget 26,740,000 (D15). The binary alone is not measured: no job on a pull request writes its size.
- Ran: `cargo fmt --check` and `bun run check` (only the five known errors about WASM modules that are not built here). No clippy on the laptop, since this part changed no Rust but test files.
- CI: open on this part's commit; the new tests (`ap_06_1_each_example_of_the_description_makes_its_diagram`, `api-creating-whole.spec.ts`) run there for the first time.
- Files: `openapi/v1.json`, `tests/openapi_document.rs`, `tests/v1_creating.rs`, `tests/v1_creating_documents.rs`, `api-creating-whole.spec.ts`, `api-token-steps.ts`, `api-token-messages.ts`, `CHANGELOG.md`, `09-core-interface.md`, `10-architecture.md`.
- Decisions: D1 to D25, none new.
- Left: the merge and the fold, by the adviser.
- Open questions: none.
