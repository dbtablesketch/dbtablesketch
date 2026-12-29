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
