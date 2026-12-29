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
- [x] Part 2 SQL and DBML make a diagram (2026-12-29)
- [x] Part 3 Documents and patches make one too (2026-12-30; its tests have not run yet, CI on its commit is open)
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
- D10 (2026-12-30, part 3): a `document` without tables makes a diagram, while SQL, DBML and a patch without one answer `invalid_schema`. Reason: AP-05.2 lets every document that `/schema-full` answers be sent back, and an empty diagram has one.
- D11 (2026-12-30, part 3): a diagram made from a `document` has new times in its `meta` too; everything else stays, `app_version` as well. Reason: it is a new diagram, and AP-05.2 names the id and the times alone.
- D12 (2026-12-30, part 3): a `document` of a newer format answers `format_too_new` also when its known parts changed shape. `PUT` and `POST /api/diagrams` answer `invalid_document` for such a one, which stays as it is. Reason: SV-06.7 names the version as the cause.
- D13 (2026-12-30, part 3): what is wrong with a patch as a whole (`patch_invalid`, `patch_too_deep`, `patch.version` with `patch_version_unknown`) is `invalid_fields`, and what is wrong with one operation is `invalid_schema` with `op_index`, from 0. Reason: AL-03.4 asks for the first, AP-06.5 for the second.
- D14 (2026-12-30, part 3): a zero byte in a diagram's name or description answers `invalid_schema`, whatever the input. Reason: these two are text columns; everything else is only in the document, where JSON writes it as `\u0000`.
- D15 (2026-12-30, part 3): `docker.compressedBytes` goes from 23,750,000 to 26,740,000: 24,305,343 measured on part 2's commit, the first with the import (21,950,083 before it), plus about 10%, rounded up to the next 10 kB. Building `sqlparser` for size (`opt-level` `s`) was measured and left out: the binary shrinks by 212 kB (gzip, 10,399,027 to 10,186,957 on macOS, without the app in it), which does not reach the old budget, and the parser would probably be slower. Reason: the feature needs the parsers, the layout and the core's requests in the server.

## Handoff

- Done: part 3. `POST /v1/diagrams` takes `document` and `patch` too, so all four inputs of AP-06.1. A document gets a new id and new times and is stored in the current format (`copy_of_document` in `made_diagram.rs`); `dialect` with it is refused (`dialect_not_allowed`), without it a patch is (`dialect_required`). `name` wins in both.
- For `proposals-server`: `read_patch` in `features/diagram_making/patch_input.rs` checks version, size, shape and depth as the app does for a link, and knows nothing of `/v1`. The size is that of the patch written without white space, since the body is read by then. An operation without a name is left to the core, which gives its `op_index`.
- `invalid_schema` can have `op_index`. The words are the server's own by kind: an operation that names an unknown object (`RefusalReason::UnknownObject`), that clashes (`Conflict`), or any other mistake. The name of a misspelled field is not told; the core has it in `details.field`.
- Not run yet, since no test runs on the laptop: `tests/v1_creating_documents.rs` (AP-05.2, AP-06.1 to AP-06.3, AP-06.5), `tests/v1_creating_patches.rs` (AP-06.1, AP-06.3 to AP-06.5, AL-03.4), the tests in `patch_input.rs`, the new cases in `v1_bodies.rs` and `deep_inputs.rs`. Ran: clippy over the workspace with all targets, `cargo fmt --check`, `bun run check` (only the five known errors about WASM modules that are not built here), `cargo clean`.
- CI: on part 2's commit `d43a52d8` its new tests passed on SQLite, PostgreSQL 15, macOS and Windows, and `server e2e` passed. `docker image` failed there, for the budget alone, and `docker passed` with it; the budget is raised in a commit of its own (D15). The editor's e2e shards `app 1/6` and `app 5/6` were still running when this part was pushed. On this part's commit CI is open: read it first.
- Sizes: the image is 24,305,343 bytes (gzip; 60,482,577 unpacked) on part 2's commit `d43a52d8`, the first with the import, over the old budget of 23,750,000; now 26,740,000 (D15). This part's size is not measured yet.
- For a new route with a body: its example goes into `example_body` in `tests/common/v1_requests.rs`, else the tests over all routes fail. The steps for sending new diagrams are in `tests/common/v1_new_diagrams.rs`. A schema of `openapi/v1.json` may name its own `additionalProperties`, which the tests then keep (used for `unknown_field`).
- For part 4: `schema_too_large` for `ddl` and `dbml` is answered by the core, after the import's thread has started and not before; for `patch` it is answered before. A body over the limit still answers `body_too_large`, where AP-10.5 wants `diagram_too_large`: change `creating.rs`, `TooLargeError` in `openapi/v1.json` and `tests/v1_bodies.rs`. Nothing looks at the size of the document that was made, which can be over `DBTABLESKETCH_MAX_DIAGRAM_BYTES`: when that is set low, and for a `document` sent without white space, since it is stored with the file format's indentation. When the client hangs up, the import goes on but its diagram is not stored (AP-06.7, D4).
- For part 4: a body nested over 127 levels is no JSON to `serde_json`, so a `document` or `patch` 100,000 levels deep answers `invalid_json`; only the test with the binary is missing. The size of a patch is counted, and `create` reads the document a second time, on the runtime's threads and not the import's: a few hundredths of a second for 10 MB, not measured.
- For part 4: a panic's message goes to the log through Rust's own hook and can quote the text it stopped at. Not tried: brackets up to sqlparser's 50 around something wrong, which it may read many times over (`maybe_parse` in `FROM ((((...`); measure the time.
- For the adviser: the app's `#dbml=` link ignores `database_type` (D6), a small fix of its own.
- Decisions: D1 to D15.
- Files: `patch_input.rs`, `made_diagram.rs`, `creating.rs`, `error.rs`, `openapi/v1.json`, the tests above, `numbered_ids.rs` in the core's `tests/common/` (moved out of `link_patch_fixtures.rs`), `server-tests-on-both-databases.ts`, `09-core-interface.md`, `CHANGELOG.md`.
- Checked by the adviser on the commits, part 3 server code read whole on 2026-12-30: nothing to fix, the raised budget of the image (D15) is fine; its tests have not run yet.
- Left: parts 4 to 6.
- Open questions: none.
