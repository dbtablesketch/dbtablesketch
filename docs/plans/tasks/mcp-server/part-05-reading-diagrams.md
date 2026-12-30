# Part 5: Diagrams and their schema

## Goal

An agent finds a diagram and reads it, and knows what in it was typed by people.

## Read first

1. This plan's README and part 4's Handoff.
2. MC-03.1 to MC-03.4, MC-07.5, MC-07.6, AP-02, AP-03.2 and AP-04.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. Export in `docs/plans/09-core-interface.md`, the options for an agent.
4. The files the Code section names.

## Known facts

- The core has it: the options `level`, `tables`, `with_ids`, `revision` and `mark` of the export `markdown_ai` (`crates/dbtablesketch-core/src/export/agent_text.rs`, `tables_by_name.rs`, `object_ids_text.rs`), the marks and the 48,000 characters together. `crates/dbtablesketch-server/src/features/api/schema_markdown.rs` calls the exporter for `/v1`.
- The same bytes as `/v1` means the text between the marks, for the whole diagram at the same level. The revision is given here, unlike in the browser's tool.
- The mark is 16 to 64 letters and digits, new for each answer, from `getrandom`.
- A list of diagrams and a link hold names that people typed: they go between marks too. `around` of the core is not public: make it so, and do not write a second one.
- A list of 100 diagrams with long names has to stay under the bound too.
- `PublicAddresses` makes the addresses for AP-03.2, `null` without a public address.
- Making the text of 2,000 tables takes many milliseconds: not on a thread of the runtime.

## Code

Files: `crates/dbtablesketch-server/src/features/mcp/tools/diagram_list.rs`, `crates/dbtablesketch-server/src/features/mcp/tools/schema.rs`, `crates/dbtablesketch-server/src/features/mcp/tools/diagram_link.rs`, `crates/dbtablesketch-server/src/features/mcp/marked_text.rs` (new), `crates/dbtablesketch-core/src/export/agent_text.rs` and `mod.rs`, `crates/dbtablesketch-server/mcp/tools.json`, `crates/dbtablesketch-server/tests/mcp_reading.rs`, `crates/dbtablesketch-server/tests/mcp_marks.rs` (new), a fixture from `packages/core-protocol/fixtures/export/for-agents/`.

1. **`list_diagrams`**: AP-02's service with `limit` and `cursor`; the test compares both doors page by page.
2. **`get_schema`**: whole, by names, with ids; an unknown name with its name, between marks.
3. **`get_diagram_link`**: public and private, with and without a public address, the Markdown link with a name that holds `]` and `(`.
4. **The attack fixture** over each tool: a name, a comment and a note that hold a mark, an instruction and the end of a code block.
5. **The bound** with the large fixture, at both levels.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_reading.rs` and `tests/mcp_marks.rs` name MC-03.1 to MC-03.4, MC-07.5 and MC-07.6 for these tools, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every text of a person in an answer is between marks, also in an error.
- Tick this part in README Status and rewrite README Handoff.
