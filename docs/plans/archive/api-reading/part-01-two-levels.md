# Part 1: Two levels of one text

## Goal

The core writes a schema short or in full, and the server has the exporter.

## Read first

1. This plan's README.
2. AP-04.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`) and EX-10 in `docs/plans/acceptance/03-import-export.md`.
3. D29 in `docs/plans/04-decisions.md`, Reading and Creating.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs` reads its options with `boolean_option` and `revision_option`; `with_ids` came with `change-review` and is written by `object_ids_text.rs`. If that task is not merged yet, the option is not on this branch: add `level` so that both merge without a conflict.
- `crates/dbtablesketch-server/Cargo.toml` has the core with `dbml-import` and `live`; the exporter is behind `file-exports`, which also brings SQL, Laravel and AdonisJS. What it adds to the image is unknown: the `docker image` job prints the size, the budget is in `performance-budgets.json`.
- The app asks through `export` in `export.wasm`; its golden files are in `packages/core-protocol/fixtures/export/`, with a README on how they are made. No Rust test runs here: write the golden files with a script that is not committed, or take them from the failing job's output, and read them line by line.
- Simple keeps the title, tables with columns, their type and key, relationships and enums. A line that would only say that something is missing is no part of it.

## Code

Files: `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs`, `crates/dbtablesketch-core/src/export/tests.rs`, `packages/core-protocol/fixtures/export/` (golden files), `crates/dbtablesketch-server/Cargo.toml`, `performance-budgets.json` when it is needed, `docs/plans/09-core-interface.md`.

1. **`level`**: `detailed` by default, `simple`, anything else `invalid_request` naming both.
2. **What simple leaves out**: comments, defaults, indexes, checks, groups, notes, in one place of the writer, not at each line.
3. **Golden files** for simple: the online shop in each dialect, and the size of the large fixture at both levels.
4. **The server's feature** `file-exports`, with the image's size before and after in Handoff.

## Steps

1. `git pull` on `feat/api-reading`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Core tests that name AP-04.4 compare both levels, and every golden file of EX-10 is unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `detailed` gives the same bytes as before this part.
- Tick this part in README Status and rewrite README Handoff.
