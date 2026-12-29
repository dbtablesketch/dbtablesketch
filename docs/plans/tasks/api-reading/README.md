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
- [ ] Part 2 The schema as JSON
- [ ] Part 3 Markdown, and the whole document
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

## Handoff

- Done: part 1. The Markdown export takes `level` (`simple`, `detailed`; anything else `invalid_request`). What `simple` leaves out is in one place, `simple_diagram` in `crates/dbtablesketch-core/src/export/schema_level.rs`: it gives a diagram without those things, and the writer writes that. The server has the core's `file-exports`.
- Not run yet: `crates/dbtablesketch-core/tests/markdown_levels.rs` (AP-04.4: six golden files in `packages/core-protocol/fixtures/export/simple/`, and the large fixture at 1,147,542 and 829,542 bytes). The golden files and the two sizes were made by a script from the golden files of EX-10, not by the Rust writer, so a difference may be in either. `cargo clippy` (core, core without features, server), `cargo fmt --check` and `cargo clean` ran. `bun run check` passed its format and lint steps and stopped in the typecheck of the app at five imports of `wasm-modules/`, which are not built in this worktree; CI builds them.
- CI on part 1's commits is open, and so was CI on `620d0226`, the commit it started from.
- Image: 21,663,440 bytes before (the `docker image` job of 2026-12-29, run 52502913105, on `feat/change-review`), budget 23,750,000. After: read it in the `docker image` job of part 1's commit and write it here. Nothing in the server calls an exporter before part 3, so the linker may leave them out until then: look at the number again there.
- Checked by the adviser on the commits 094513a1 and 2c8dc21a and their files, nothing to fix; their CI was still open.
- Left: parts 2 to 6.
- For part 2: `SchemaLevel::from_name` and `simple_diagram` are public in `dbtablesketch_core::export`, for `?level=` and for the JSON. `simple_diagram` keeps `nullable`, `auto_increment` and `identity` on a column (D6 says what the answer shows) and sets `primary_key` for the columns of a primary index.
- When `change-review` (#1323) is merged into this branch: `markdown_ai_exporter.rs` conflicts in three small places that both tasks had to change (the imports, `enum_lines`, `write`). Take that task's side, then put back `use super::schema_level::...`, the `match` on `self.level` for an enum without values, and in `write` the lines from `let level` to `whole_document];` with `MarkdownWriter::new(level, document, whole_document)`. With `with_ids` the short text then lists only the ids of what it shows, since the writer has the short diagram; add a test for that.
- Decisions: D1 to D6.
- Files: `schema_level.rs`, `markdown_ai_exporter.rs`, `markdown_levels.rs`, `docs/plans/09-core-interface.md` (Export).
- Open questions: none.
