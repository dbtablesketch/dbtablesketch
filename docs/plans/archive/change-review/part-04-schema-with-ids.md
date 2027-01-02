# Part 4: The schema with ids, and how to answer

## Goal

The copied text is all a chat needs to write a patch that runs.

## Read first

1. This plan's README and part 3's Handoff.
2. AI-10.2 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), with EX-10 in `docs/plans/acceptance/03-import-export.md`, and MC-03.3.
3. D7, D10 and D11 in `docs/plans/archive/patch-contract-and-prompts/README.md`.
4. The files the Code section names.

## Known facts

- The exporter is `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs`, in `export.wasm` (budget: its size on CI plus 5%); `export` takes `options`, and the scope is cut by `export_scope.rs`.
- MC-03.3 names the revision as well: the server has one, a file has none. Leave a place for it that is left out when there is none.
- The rules, examples and prompts are in `packages/core-protocol/src/link-prompts/`, without imports from the app; `examples.test.ts` and `prompt-texts.test.ts` hold them to the contract. The website reads that entry too, and `/agents.md` must stay the same bytes.
- What a chat has to know: the operations a proposal may hold with their fields, that an id from the list means that object, that a new object gets a short id of the writer's own and is named by it later, that no positions are needed, and that the answer is one JSON code block (more when it is long). The whole contract has tens of thousands of characters, too many to copy each time.
- A diagram's texts can hold orders to a model. Say in the text that they are data. The marks of MC-07.5 are another task's.
- `EX-10.5` failed twice in `e2e (app 4/6)` on `4ed5a280` and passes on develop. It is Markdown for AI of a selection, which this part changes too: when it fails again, find the cause and mend it, do not only run it again.
- Begin with the check runs of `64d30d5f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs`, `crates/dbtablesketch-core/src/export/object_ids_text.rs` (new), `packages/core-protocol/src/link-prompts/answer-text.ts` (new) with its tests, `packages/core-protocol/fixtures/answers/` (new), `crates/dbtablesketch-core/tests/export_fixtures.rs`, `docs/plans/09-core-interface.md`.

1. **The option `with_ids`**: a second part with one line for each object of the answer, its kind, name and id: tables, columns, indexes, checks, relationships, enums, groups, notes and named schemas. Without it the bytes are as before.
2. **`answerText({ question, dialect, schemaText })`**: the question, how to answer, the schema. Its length without the schema is at most 12,000 characters, and a test says so.
3. **The examples** in it are run in a test against the contract's `$defs/proposal` and, through the native core, against the fixture diagram they are written for.
4. **Golden answers** in `fixtures/answers/`: the five a person asks for most (new tables with relationships, a column more, a rename, a removal, a group with a note), for each of the five dialects where they differ, and the faulty ones that part 8 needs.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-10.2's text has Vitest and Rust tests that name it.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The website's `/agents.md` and the prompts page are unchanged.
- Tick this part in README Status and rewrite README Handoff.
