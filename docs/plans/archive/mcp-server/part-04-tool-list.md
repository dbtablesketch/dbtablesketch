# Part 4: The tool list, and the first tool

## Goal

One file says what there is, and every later tool only adds its function.

## Read first

1. This plan's README and part 3's Handoff.
2. MC-07.1 to MC-07.4, MC-03.5, MC-04.4 and AL-03 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, The tools.
4. The specification 2026-07-28, Tools: annotations, `isError`, and what a list says about caches.
5. The files the Code section names.

## Known facts

- The file has all eight tools from this part on; a tool without its function yet stands in a list in the test that part 8 empties, and is left out of `tools/list`.
- The texts of the browser's tools (`apps/web/src/lib/i18n/agent-tool-messages.ts`) were tried on agents: keep their wording where the tool does the same. The limits come from `packages/core-protocol/proposal-limits.json`, the types from the core's `dialect_types_text`, the contract from `packages/core-protocol/schema-patch-contract.json`, which `crates/dbtablesketch-server/src/features/api/reference.rs` has already.
- The contract was 47,015 characters on 2026-12-29, so its introduction has about 700 left of the 48,000: a test over every dialect and both parts.
- An argument is checked by the input's schema of the file and then read; both have to say the same. `jsonschema` is a test's dependency only: the reading is by hand, as `RequestFields` does it for `/v1`, and a test runs the schema over the same cases.
- An unknown tool is `-32602`; a tool that the token's scope hides is a result with `insufficient_scope`. An unexpected failure is `-32603` with SV-01.11's message, its cause in the log.
- `outputSchema` and structured data are left out (D31). `rmcp` asks the handler's `get_tool` for headers that a schema may name; ours name none.
- The fold of `proposals-server` is on develop since 11:15 (`8219da0e`), docs only: its plan is in `docs/plans/archive/proposals-server/` there. Merge develop in with your first push (`git merge origin/develop -m "chore:[#216] merge develop into feat/mcp-server"`).
- `tools.json` is what the website's reference and Connect an agent (the next task, `mcp-setup-and-reference`) read too: keep each field in it plain data, with nothing that only Rust can work out.
- By the time this part has something to push, the Rust jobs of the starting commit should have ended. Look, and wait for them if they have not; the browser jobs need not be waited for.
- Begin with the check runs of `c1c41fb4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/mcp/tools.json`, `crates/dbtablesketch-server/src/features/mcp/tool_list.rs`, `crates/dbtablesketch-server/src/features/mcp/tool_answer.rs`, `crates/dbtablesketch-server/src/features/mcp/arguments.rs`, `crates/dbtablesketch-server/src/features/mcp/tools/mod.rs`, `crates/dbtablesketch-server/src/features/mcp/tools/dialect_rules.rs` (new), `crates/dbtablesketch-server/src/features/mcp/server_handler.rs`, `crates/dbtablesketch-server/tests/mcp_tool_list.rs`, `crates/dbtablesketch-server/tests/mcp_dialect_rules.rs`, `crates/dbtablesketch-server/tests/common/mcp_answers.rs` (new).

1. **The file**: title, description, input schema, scope, error codes, annotations of MC-07.3; read once at the start, and a broken one fails every test.
2. **The registry**: a tool is a type with its name and its call; a name without one, or one without a name, fails a test.
3. **The list** by scope, in the file's order, marked `private`.
4. **The answer**: Markdown; an error begins with its code, then what to do next, with `line` or `op_index`. One function makes it from `AppError`, so a code of `/v1` is the same here.
5. **The codes**: each answer of a test is written down, and a listed code that no test got fails, as `scripts/ci/openapi-codes-met.ts` does it for `/v1`.
6. **`get_dialect_rules`**.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_tool_list.rs` names MC-07.1 to MC-07.4 for what is there, `tests/mcp_dialect_rules.rs` names MC-03.5.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every description says when to use the tool and what it does not do.
- Tick this part in README Status and rewrite README Handoff.
