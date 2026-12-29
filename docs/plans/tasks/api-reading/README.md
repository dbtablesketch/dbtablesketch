# api-reading Reading a schema through /v1 (#208)

Task A3 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D29). After it a program with a token reads what a database looks like, as JSON or as Markdown, short or in full, or takes the whole document; it reads the types and the patch format, asks cheaply whether something changed, and the admin can set a limit.

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue api-reading part N from docs/plans/tasks/api-reading/README.md.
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
- [ ] Part 4 Types, the patch format, and tags
- [ ] Part 5 The admin's limit
- [ ] Part 6 Held to its word, and ready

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

## Handoff

- Done: part 3. `/schema` answers JSON or Markdown for AI (`?format=`, then `Accept`), and `GET /v1/diagrams/{diagram_id}/schema-full` the whole document with `revision` and `updated_at`. `answer_form.rs` reads the form and level of a request (`AnswerForm`), `schema_markdown.rs` calls the core's exporter, `schema_body.rs` has only the JSON. The bound for array dimensions is `array_suffix` in the core's `column_type_text.rs`, a commit of its own.
- Not run yet: `v1_schema_markdown.rs` (AP-04.3, AP-04.4), `v1_whole_document.rs` (AP-05.1, AP-05.3), the unit test in `answer_form.rs`, the core's new one in `column_type_text.rs`, and `v1_schema.rs`, whose steps moved to `tests/common/v1_diagrams.rs`.
- Ran: `cargo clippy --all-targets` (core with `file-exports`, server), `cargo fmt --check`, `cargo clean`, prettier over everything, eslint and tsc over `scripts/`; every example of `openapi/v1.json` fits its schema (ajv).
- CI: the whole run of `cab4ddd4` ended with one failing test, in `rust` (ubuntu and windows) and `server tests (PostgreSQL 15)`: `tm_03_1_no_other_file_writes_a_route_below_a_diagram` knew only the table of `/api`. It is mended in a commit of its own: the test now names the table of `/v1` too. Every other test of parts 1 and 2 passed there, on both databases. CI on part 3's push is still open: part 4 begins with its check runs.
- Image: 21,819,704 bytes on `cab4ddd4` (gzip, budget 23,750,000). Part 3's is not measured yet: part 4 reads it in the job `docker image`, and the size of `core.wasm` in `wasm`, which the bound changes by a few bytes.
- Checked by the adviser on the commits f7b00ad6, eec9b888 and 594e14d7 and their files, nothing to fix; their CI was still open.
- Left: parts 4 to 6.
- For part 4: the form of an answer for the entity tag is `AnswerForm`. `read_schema` puts `Vary: Accept` around what `write_schema` answers, so a 304 made in there has it too. `write_schema` reads the diagram with `open_in_place`, whose `find_in_place` alone already gives the revision, before the document is read. A 304 has no body, and `assert_v1_answer` and `assert_described` read JSON from every answer.
- For `api-creating` (AP-05.2): `document` of `/schema-full` is the stored text as it is, so the test can send it to `POST /v1/diagrams`; use `every-field.dbts.json`, and `create_diagram` of `tests/common/v1_diagrams.rs` to store it.
- Seen, for the adviser: the app's own TypeScript still writes `[]` without a bound (`column-types.ts` of the tables panel, `change-words.ts` of the version history, and the TypeScript core), so a file with a very large number can still fill a browser tab.
- When `change-review` (#1323) is merged into this branch (still open on 2026-12-29): `markdown_ai_exporter.rs` conflicts in three small places that both tasks had to change (the imports, `enum_lines`, `write`). Take that task's side, then put back `use super::schema_level::...`, the `match` on `self.level` for an enum without values, and in `write` the lines from `let level` to `whole_document];` with `MarkdownWriter::new(level, document, whole_document)`. With `with_ids` the short text then lists only the ids of what it shows, since the writer has the short diagram; add a test for that. `ExportInput` in the server's `schema_markdown.rs` may need what that task added.
- Decisions: D1 to D9.
- Files: `answer_form.rs`, `schema_markdown.rs`, `schema_body.rs`, `handlers.rs`, `dto.rs`, `routes.rs`, `route_rules.rs`, `openapi/v1.json`, `tests/v1_schema_markdown.rs`, `tests/v1_whole_document.rs`, `tests/common/v1_diagrams.rs`, the core's `column_type_text.rs` and its four callers, `docs/plans/09-core-interface.md`, `docs/plans/06-data-model.md`, `CHANGELOG.md`.
- Open questions: none.
