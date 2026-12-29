# Part 4: Read the schema

## Goal

An agent knows the diagram as it is on the screen, and what it may write.

## Read first

1. This plan's README and part 3's Handoff.
2. MC-08.2 and MC-08.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), MC-03.2, MC-03.3, MC-03.5, MC-07.5 and MC-07.6 there too.
3. The files the Code section names.

## Known facts

- The short level is `api-reading`'s part 1, an option `level` of the Markdown export. If that task is not merged when this part starts, the adviser has said in Handoff which commits to take: do not write it a second time.
- `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs` and `object_ids_text.rs` write the text and the ids; the scope comes from ids of tables, the tool has names, and two schemas may have a table of one name. The exporter is in `export.wasm`, so `core.wasm` does not grow.
- `TakeToAiSource.readSchema` (`apps/web/src/lib/features/take-to-ai/`) reads the open diagram with its unsaved changes.
- The contract is `packages/core-protocol/schema-patch-contract.json`, 47,015 bytes: 48,000 characters leave little room for the limits beside it. The types are `catalog.get`'s; as a text they need one writer that the server can use later, so it goes into the core as well.
- Chrome's advice is 1,500 characters for one answer. MC-07.6 allows 48,000: the text of the tool says how to ask for less.
- The short level is on `feat/api-reading` (#1332), which is finished and waits for its checks. When it is merged as this part starts (`gh pr view 1332 --json state`), merge develop in; when not, merge that branch: `git fetch && git merge origin/feat/api-reading -m "chore:[#1311] merge feat/api-reading into feat/webmcp"`. This task is then merged after #1332. `level`, `SchemaLevel` and `simple_diagram` are in `crates/dbtablesketch-core/src/export/schema_level.rs`, golden files in `packages/core-protocol/fixtures/export/simple/`.
- `core.wasm` has 1,619 bytes left of its budget (486,381 of 488,000): what this part adds belongs behind `file-exports`, so into `export.wasm` (259,231 of 269,700 before both tasks). The names of tables need no core at all when the page finds their ids.
- The text of the types (`get_dialect_rules`, `types`): `crates/dbtablesketch-server/src/features/api/reference.rs` on that branch has the fields AP-08.1 names. The text says the same fields, short, one type a line.
- A table's name in `tables` may be `schema.name` where two schemas have one of that name: a name that fits two is refused with both.
- The input's limit of MC-03.5 is the import's 10 MB (`LARGEST_IMPORT_BYTES`); the message's 2,000 and the title's 80 are PR-01.4's. All three in `proposal-limits.json`, and a core test that its number for the input is the core's.
- `bun run check` once at the end, and one `cargo` at a time: the laptop is short of memory.
- Begin with the check runs of `d3b1f931`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/export/` (names, marks, the limit, the text of the types), `packages/core-protocol/` (generated types, golden files), `apps/web/src/lib/features/agent-tools/get-schema.ts`, `apps/web/src/lib/features/agent-tools/get-dialect-rules.ts` (new), `apps/web/tests/e2e/agent-reading.spec.ts` (new), `docs/plans/09-core-interface.md`.

1. **`get_schema`**: `level`, `tables`, `with_ids`. A name the diagram does not have is refused by name.
2. **The marks** of MC-07.5 around everything typed by people, with the sentence before them, and a fixture whose comment holds such a mark.
3. **Too long**: the names of the tables with their number of columns instead, and what to ask for.
4. **`get_dialect_rules`**: `types` and `patch`, for the diagram's dialect when none is named.
5. **Annotations** on all four tools: which only read, and that `get_schema` holds what people typed.
6. **No request** leaves the page while the three tools of the editor run: Playwright counts them once their code is loaded.

## Steps

1. `git pull` on `feat/webmcp`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-08.2 and MC-08.8 have tests that name them, core tests for the marks and the limit among them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Without the new options the export's golden files are byte for byte as before.
- Tick this part in README Status and rewrite README Handoff.
