# Part 1: The import, on the server

## Goal

The server can do what the app's Import does, and nothing in a text can end the process.

## Read first

1. This plan's README.
2. AP-06.4, AP-06.5 and AP-10.7 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, Creating.
4. Import and `patch.apply` in `docs/plans/09-core-interface.md`.
5. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/Cargo.toml` has the core without `import`: the feature brings `sqlparser` (pinned) and the JSON, SQL and Rails parsers. What it adds to the image is unknown: read the `docker image` job, the budget is 23,750,000 bytes.
- `Core` (`crates/dbtablesketch-core/src/core.rs`) takes messages and answers with events; the harness (`crates/dbtablesketch-core-harness/`) drives it natively, jobs with their progress included. `CoreEnvironment` gives it ids and the time.
- `check_import_size` and `LARGEST_IMPORT_BYTES` are in `crates/dbtablesketch-core/src/import/`; `detect_importer` and the dialect's detection are the link's (PG-04.1). DBML sets its own layout, SQL the import's.
- `sqlparser` has a recursion limit of its own; our own tokens' reader, the DBML parser (`rowan` drops a deep tree by recursion), `serde_json` (128 levels) and the pre-passes have theirs or none. Each is tried with 100,000 levels: brackets in an expression, nested comments, blocks in DBML, arrays in JSON.
- Rails is no input of the API: a text that is one is read as SQL or refused, never as Rails.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `crates/dbtablesketch-server/src/features/diagram_making/` (new: `mod.rs`, `made_diagram.rs`, `import_thread.rs`), the core where an input goes too deep, `crates/dbtablesketch-server/tests/diagram_making.rs`, `crates/dbtablesketch-server/tests/deep_inputs.rs` (new).

1. **`make_diagram(input, name, dialect)`**: the document's text, the counts, warnings and skipped statements with their lines, or why not with line, column or operation.
2. **The thread** with its stack, and a panic in it that becomes an error of the one request.
3. **The deep inputs**, against the function here and against the binary in part 4.
4. **The counts** of the SQL fixtures of CR-03.5 as the app's import gives them, and no two tables overlapping.
5. **Sizes**: the image and the binary before and after, in Handoff.

## Steps

1. `git pull` on `feat/api-creating`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/diagram_making.rs` names AP-06.4 and `tests/deep_inputs.rs` AP-10.7, and both pass on Ubuntu and Windows.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No `unsafe`, and no parser runs on a thread with the default stack.
- Tick this part in README Status and rewrite README Handoff.
