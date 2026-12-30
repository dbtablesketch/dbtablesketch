# Part 2: The door

## Goal

Whoever `/v1` refuses, `/mcp` refuses too, before it looks at the body.

## Read first

1. This plan's README and part 1's Handoff.
2. MC-01.5, MC-01.6, MC-05.1, MC-05.2, MC-06, AP-01.3 to AP-01.6, AP-10.3, AP-10.4 and AP-10.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, Sign-in and Limits.
4. The files the Code section names.

## Known facts

- The layers of `/v1`: `require_token` (`crates/dbtablesketch-server/src/features/api/token_bearer.rs`), `refuse_while_closed` (`closed_api.rs`), which also leaves the admin's limit for `RequestLimitService` (`request_limit.rs`), and `require_setup` (`crates/dbtablesketch-server/src/features/auth/guards.rs`). `require_token` takes one scope for a route: here every token with `read` comes in, and the tool looks at the scope.
- `refuse_cross_origin_requests` there checks `Origin` for `/api`, and for a request without one `Sec-Fetch-Site`. It lets `GET` through, so `GET /mcp` from another site answers 405 or 403: say which in the test.
- The order: origin, setup, switch, token, limit. A request that is refused for its origin counts for nobody.
- `/.well-known/` is the app's page today (`serve_app_path` in `crates/dbtablesketch-server/src/routes.rs`), or a redirect to `/login`. Only paths that begin with `oauth-` or `openid-configuration` change.
- A session cookie is no token, and an `Authorization` that is not `Bearer` is none either.
- Found by the adviser in part 1, fix it with a test: `refuse_other_revisions` reads the message with `unwrap_or_default`, so valid JSON of which one field has another type (`params` as a list, `_meta` as a text, `protocolVersion` as a number, a list of messages) counts as a message without id and method. Without the header it then passes the refusal of D7 and reaches `rmcp`, which takes it for 2025-03-26. Read method, id and `_meta` leniently, each on its own, so that a request without the header is refused whatever its other fields are. A body that is no JSON stays with `rmcp`, for part 3.
- Hold your first push until the Rust jobs and `docker image` on the starting commit have ended: they are the first run of this branch's tests, and the size of the image is read there.
- The fold of `proposals-server` (#1413) moves its plan to `docs/plans/archive/proposals-server/` when it merges, within the hour.
- Begin with the check runs of `654b77d3`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/mcp/routes.rs`, `crates/dbtablesketch-server/src/features/api/token_bearer.rs`, `crates/dbtablesketch-server/src/features/api/closed_api.rs`, `crates/dbtablesketch-server/src/routes.rs`, `crates/dbtablesketch-server/tests/mcp_door.rs`, `crates/dbtablesketch-server/tests/mcp_limit.rs`, `crates/dbtablesketch-server/tests/no_oauth.rs` (new), `crates/dbtablesketch-server/tests/v1_closed.rs`.

1. **The layers** in that order, shared with `/v1` and not copied.
2. **401** with `WWW-Authenticate: Bearer` and no `resource_metadata`, for every method of HTTP and of MCP, and every ending of AP-01.6.
3. **`cross_origin`** also with a working token, and no `Access-Control-` header on any answer, an `OPTIONS` too.
4. **One count** for both doors, by token and by address, with the headers on 200 and 429.
5. **`/.well-known/`** as MC-05.2 says, signed in, signed out and before setup.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/mcp_door.rs`, `tests/mcp_limit.rs` and `tests/no_oauth.rs` name MC-01.5, MC-01.6, MC-05.1, MC-05.2, MC-06.1 and MC-06.2; AP-10.8 has its half for `/mcp`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each refusal is tried with a body that would run a tool, once there is one: leave the case for part 4 in Handoff.
- Tick this part in README Status and rewrite README Handoff.
