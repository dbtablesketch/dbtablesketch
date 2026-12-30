# Part 1: The endpoint, and what it weighs

## Goal

A client of each revision connects, and what the SDK adds is known before anything is built on it.

## Read first

1. This plan's README.
2. MC-01 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, The transport.
4. The specification 2026-07-28, Streamable HTTP and Versioning; Lifecycle of 2025-11-25.
5. The files the Code section names.

## Known facts

- Measure first: the image of `docker image` before and after (SV-02.9; the budget and the last number stand in the Handoffs of `api-creating` and `proposals-server`). Features: `server` and `transport-streamable-http-server` without the default ones; `macros` is not needed. `rmcp` is Apache-2.0; `scripts/ci/crate-licenses.ts` looks at what it brings, and `exact-crate-pins.ts` wants `=`.
- The digest of a proposal needs `serde_json` without `preserve_order`: look with `cargo tree -e features -i serde_json` that nothing turns it on (the digest's test fails too).
- `StreamableHttpServerConfig` in 3.17.1: `legacy_session_mode` false and `json_response` true give one JSON object and no session. `allowed_hosts` lets only `localhost`, `127.0.0.1` and `::1` in by default: turn it off (`disable_allowed_hosts`), since part 2 checks `Origin` and the server answers under any host elsewhere too. The limit of a body is its own setting.
- `supported_protocol_versions` of the handler is what `server/discover` lists and `initialize` agrees to. But the check of the header `MCP-Protocol-Version` compares with every revision the SDK knows, 2025-03-26 and 2024-11-05 too, answers plain text for an unknown one, and takes a request without the header for 2025-03-26. So this server needs a check of its own for MC-01.2.
- `subscriptions/listen` and everything else that is not offered has to be an unknown method, and no answer may become a stream.
- `rmcp` cancels a handler when its client hangs up. That is fine for reading; part 7 needs work that goes on.

## Code

Files: `crates/dbtablesketch-server/Cargo.toml`, `crates/dbtablesketch-server/src/features/mcp/` (new: `mod.rs`, `routes.rs`, `server_handler.rs`, `revisions.rs`), `crates/dbtablesketch-server/src/routes.rs`, `crates/dbtablesketch-server/tests/mcp_revisions.rs`, `crates/dbtablesketch-server/tests/common/mcp_requests.rs` (new), MC-01.2 in the acceptance file.

1. **The dependency** and the size, in Handoff; above the budget, the smaller set of features first.
2. **The route**: `/mcp` as a service beside `/v1`, so that no path at it reaches the app's page.
3. **The handler**: name, version, the capability `tools` alone, the three revisions, an empty list of tools.
4. **The revisions**: a test for each, with `initialize` and without; another one by D2, in the header, in `_meta` and in `initialize`.
5. **The helper** of the tests: one function that sends a method in a given revision and checks that the answer is one JSON object without `Mcp-Session-Id`.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_revisions.rs` names MC-01.1 and MC-01.2.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No answer has the content type `text/event-stream`.
- Tick this part in README Status and rewrite README Handoff.
