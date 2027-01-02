# api-reading Reading a schema through /v1 (#208)

Task A3 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D29). After it a program with a token reads what a database looks like, as JSON or as Markdown, short or in full, or takes the whole document; it reads the types and the patch format, asks cheaply whether something changed, and the admin can set a limit.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue api-reading part N from docs/plans/archive/api-reading/README.md.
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
| Worktree | `worktrees/api-reading` | 2026-12-29 |
| Branch | `feat/api-reading` from `origin/develop` at `726981db`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#208] summary` | 2026-12-29 |
| Pull request | #1332 (draft; part 6 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #208 (AP-04), with #209 (AP-05), #212 (AP-08), #214 (AP-10), #215 (AP-11) and #204 (AL-03); part sub-issues #1326 to #1331 (label `part`) | 2026-12-29 |
| Criteria | AP-04.1 to AP-04.4, AP-05.1 to AP-05.3, AP-08.1 to AP-08.3, AP-10.1 to AP-10.4, AP-11.3, AP-11.4, and AL-03.1's last piece (the route of AP-08.3); AP-05.2 needs `POST /v1/diagrams` and is ticked after `api-creating`, AP-10.1 (row T6) and AP-11.3 after `proposals-server` (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/api-reading`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#208] merge develop into feat/api-reading"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/api-reading/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- A route of `/v1` has its line in `V1_ROUTE_RULES`, its description in `openapi/v1.json` and its rights from the services `/api` calls; `docs/plans/archive/api-tokens/README.md` (its Handoff) says how, and what a new Rust test has to know.
- Names, comments and notes in an answer are data somebody typed: nothing in them changes what a route does, and no error quotes them.
- No page, text or doc says that diagrams can be made or changed through the API, or agents connected: only what works after this task. `docs/wiki/` stays as it is.
- A new Rust test file is named in `scripts/ci/server-tests-on-both-databases.ts`.
- Another task runs beside this one in the editor: leave `features/shell/`, `features/canvas-ui/`, `features/change-review/` and `features/take-to-ai/` of the app alone, and keep part 1's change of the core small and in commits of its own, since that task needs it too.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-two-levels.md` | opus | #1326 | Markdown for AI with `level`, and the server able to write it (AP-04.4's Markdown) |
| 2 | `part-02-schema-as-json.md` | opus | #1327 | `GET /v1/diagrams/{diagram_id}/schema` (AP-04.1, AP-04.2, AP-04.4's JSON) |
| 3 | `part-03-markdown-and-the-document.md` | opus | #1328 | The schema as Markdown, and `/schema-full` (AP-04.3, AP-05) |
| 4 | `part-04-types-and-tags.md` | opus | #1329 | The routes of row T4, and an entity tag on every reading route (AP-08, AP-10.1, AP-10.2) |
| 5 | `part-05-the-admins-limit.md` | opus | #1330 | `api_requests_per_minute`, off at first (AP-10.3, AP-10.4) |
| 6 | `part-06-held-to-its-word.md` | opus | #1331 | The document checked against every answer and against the last stable release, and the pull request ready (AP-11.3, AP-11.4) |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 Two levels of one text (2026-12-29; its tests have not run yet, CI is open)
- [x] Part 2 The schema as JSON (2026-12-29; its tests have not run yet, CI is open)
- [x] Part 3 Markdown, and the whole document (2026-12-29; its tests have not run yet, CI is open)
- [x] Part 4 Types, the patch format, and tags (2026-12-29; its tests have not run yet, CI is open)
- [x] Part 5 The admin's limit (2026-12-29; its tests have not run yet, CI is open)
- [x] Part 6 Held to its word, and ready (2026-12-29; `gh pr ready` runs only once every check of its push has passed)

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/api-reading`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the short level is an option of the Markdown export in the core, `level`, with `detailed` as today's bytes. Reason: `/v1`, the page's own tools (MC-08) and MCP answer the same text, so it is written once.
- D3 (2026-12-29, adviser): the JSON of `/schema` is made on the server from the core's `Diagram`, in types of its own. Reason: `/v1` is a promise, and a field added to the document must not appear there by itself.
- D4 (2026-12-29, adviser): an entity tag is a hash of what decides the answer: the route, its form and level, the server's version, and the revision with what else the route shows. Reason: AP-10.1 wants no two of them equal, and a revision alone is equal for all.
- D5 (2026-12-29, adviser): the admin's limit counts in windows of one minute that begin with a key's first request, one number for each key. Reason: `features/rate_limit.rs` keeps the time of every request, which is right for 20 and wrong for 100,000 a minute.
- D6 (2026-12-29, part 1): `simple` also leaves out the diagram's description and whether a column is nullable; relationships keep their name and their actions, and a table without columns or an enum without values is its name alone. Reason: AP-04.4 names what stays, and a description is a comment on the diagram. The JSON of part 2 leaves out the same.
- D7 (2026-12-29, part 2): in the JSON whatever refers to a table or an enum has `id`, `schema` and `name`, and to a column or a group `id` and `name`. A column's `type` is the text Markdown for AI has, with the named enum beside it in `enum`. The fields have the document's names, since a proposal uses those. Lists are in the document's order. A table's alias is not in it. Reason: names alone do not tell two tables of one name apart, and AP-04.1 does not list the alias.
- D8 (2026-12-29, part 3): a type's text has at most 100 `[]`, in the core's `array_suffix`, for every writer. Reason: neither our schema nor a reader has a highest number, PostgreSQL keeps no declared one, and 100 is what part 2's JSON already said.
- D9 (2026-12-29, part 3): `Accept` gives Markdown when its weight for `text/markdown` is higher than for `application/json`, or the same and named more exactly (`text/markdown, */*`); in any other case JSON, never 406. `Vary: Accept` stands on whatever the handler answers, 404 and 422 too, and not on a refusal at the door (401, 403, 409), which looks at no form. Reason: that is how agents ask for Markdown, and only what `Accept` can change varies.
- D10 (2026-12-29, adviser): `/v1/schema-patch-contract` answers the file's bytes without an envelope, and AP-09.1 names it among the exceptions. Reason: AP-08.3 says "the bytes".
- D11 (2026-12-29, part 4): the tag of an answer made from the document is hashed from the diagram's id, revision, `created_at` and `updated_at`, with the route, form, level and server version of D4; that of every other answer from its text and the version. Reason: a deleted diagram's id can be used again, at revision 1, and the text of a small answer is all it shows (visibility, level, addresses).
- D12 (2026-12-29, part 4): `/v1/data-types` has the fields AP-08.1 names in types of its own (D3): not `is_listed`, which only the picker uses, nor the functions of `catalog.get`. `words` of a parameter is always there. A missing and an unknown dialect have one code, `dialect_invalid`.
- D13 (2026-12-29, part 6, from the adviser; replaces part 5's): a working token always counts for itself alone, wherever it comes from. Only a request that finds no working token counts for its client address and gets the 429, a resting token (403 `sign_in_again`) included. Reason: 64 random hexadecimal digits cannot be guessed at any speed, while one script with an old token behind a proxy would shut out every program there (AP-10.4).
- D14 (2026-12-29, part 5): not counted, and without the headers, are `/v1/openapi.json`, a closed API, an unknown path, a method a path does not take, 409 `setup_required`, and a token lookup that failed inside the server. A changed limit holds at once for the minute that runs. Reason: nothing is done for the first five, and the last is nobody's fault.
- D15 (2026-12-29, part 6): the check of AP-11.3 stands in the tests' `answer_of`, so no test of `/v1` can leave it out, and "no test ever got" is judged for each request and status, field codes included, on the SQLite run. Reason: a code met on one route says nothing of another.
- D16 (2026-12-29, part 6): for AP-11.4 also a break are a gone status, header or form of an answer, a field or header that is not always there any more, a type more in an answer, a changed default, a narrower limit and a higher scope. In a request a wider type or limit is an addition. Reason: a program written for the old description fails on each of them.

## Handoff

- Done: part 6, so all six. D13 is taken back (`a8f337ca`): a working token is counted for itself alone, and a new test answers one from an address far above the limit.
- Done, AP-11.3: every answer a Rust test gets from `/v1` goes through `answer_of`, which compares it with `openapi/v1.json` (status, headers that are always there, form, unknown and missing fields, types, codes). `ap_11_3_*` in `openapi_document.rs` tries one answer of each wrong kind. The tests write the error codes they get to the file `DBTABLESKETCH_V1_CODE_RECORD` names, and `scripts/ci/openapi-codes-met.ts` fails in the Linux Rust job when a listed one is missing, for each request and status (D15). For that `setup_required`, `internal` and `sign_in_again` are now tried on every route.
- Done, AP-11.4: `scripts/ci/openapi-breaks.ts` compares the document with that of the last stable release, in the Linux Rust job, with an example of each break and of the additions in its test (D16). `stable-release.ts` finds the release, for it and for `stable-patch-fixtures.ts`. No new CI job, so `sync-required-checks.ts` is not needed.
- CI on `9fa3a3cc` (part 5): when part 6 pushed, nothing had failed. The Rust tests had passed on SQLite and on PostgreSQL 15, those of part 5 and `markdown_levels.rs` among them; `server e2e` with the settings test of AP-10.3 was still running. The push of part 6 runs everything again.
- CI on `6699634f` (part 6): every job passed, the new checks and `server e2e` among them, but `acceptance`: two tests of parts 2 and 3 that only read files were missing in `TESTS_WITHOUT_A_DATABASE`. They are in it now, in a commit of its own.
- Not run on the laptop: every test of part 6. Ran there: clippy over the server with all targets, `cargo fmt --check`, `cargo clean`, prettier, eslint, the typecheck (`apps/web` has only the five errors about the WASM modules, which are not built there).
- Sizes on `9fa3a3cc`: image 21,948,844 bytes gzip (budget 23,750,000); all JavaScript 1,090,092 (1,160,000), first load 179,585 (190,000); `core.wasm` 486,381 (488,000), so no budget is raised; `live-core.wasm` 565,761 (600,000). The binary alone is not measured on a pull request. Part 6 adds no crate and no code to the app.
- Criteria proved whole, with tests that name them: AP-04.1 to AP-04.4, AP-05.1, AP-05.3, AP-08.1 to AP-08.3, AP-10.2, AP-10.3, AP-10.4, AP-11.4, and AL-03.1, whose last piece was the route of AP-08.3.
- Waiting for `api-creating`: AP-05.2 (needs `POST /v1/diagrams`; send `document` of `/schema-full` as it is, with `every-field.dbts.json`).
- Waiting for `proposals-server`: AP-10.1's row T6. The rows T2 and T4 are proved.
- Proved for every route there is, and whole once the routes of `api-creating` and `proposals-server` are there: AP-09.1 and AP-11.3. Their tests take a new route along from `V1_ROUTE_RULES` by themselves.
- For `api-creating`: an error's codes have to be an `enum` in the document, for each field too. `openapi-codes-met.ts` stops at an error without one, so `unknown_field` for a field of any name needs a place there first. `example_path` needs a value for a new path parameter, and tests that walk the table send no body yet.
- For `mcp-server` (MC-06.1): count with the same `api_request_limiter` and the same `CountedKey`, then `/v1` and `/mcp` share one count.
- For `proposals-server`: `json_unless_held` makes the tag from the answer's text, so a decision or the expiry changes it by itself.
- Seen, for the adviser: the app's own TypeScript still writes `[]` without a bound (`column-types.ts` of the tables panel, `change-words.ts` of the version history, the TypeScript core): a small task of its own.
- The changelog already had what can be read, in which forms, how to ask for changes only and the admin's limit (parts 2 to 5), so part 6 adds no line.
- Decisions: D1 to D16.
- Files: `request_limit.rs`, `token_bearer.rs`, `openapi/v1.json`, `tests/common/openapi_answers.rs`, `tests/common/sharing_server.rs`, `tests/common/v1_requests.rs`, `tests/openapi_document.rs`, `tests/api_tokens_ending.rs`, `tests/v1_*.rs`, `scripts/ci/openapi-breaks.ts`, `openapi-codes-met.ts`, `openapi-description.ts`, `stable-release.ts`, `stable-patch-fixtures.ts` and their tests, `changes.ts`, `workflow-gates.test.ts`, `ci.yml`, `09-core-interface.md`, `10-architecture.md`.
- Left: nothing in this task.
- Open questions: none.
