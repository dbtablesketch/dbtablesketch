# Part 3: The door

## Goal

A program with a token reads what one diagram is, and every refusal is one it can handle.

## Read first

1. This plan's README and part 2's Handoff.
2. AP-01.3, AP-03 and AP-09 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D29 in `docs/plans/04-decisions.md`, The outside.
4. The rights matrix, API (rows T1 to T6, C3, B5) in D24 of `docs/plans/04-decisions.md`.
5. The files the Code section names.

## Known facts

- `app_routes` in `crates/dbtablesketch-server/src/routes.rs` nests `/api` and gives every other path to the app: `/v1` stands beside `/api`, with its own fallback, or a wrong path answers with the app's page.
- `send_renewed_session_cookie` is a layer over everything, `refuse_cross_origin_requests` and `require_setup` are the API's. `/v1` needs the setup guard and must not get the cross-origin one (AP-09.5).
- `AppError` (`crates/dbtablesketch-server/src/error.rs`) has the envelope and most codes; missing are `invalid_token`, `insufficient_scope`, `method_not_allowed` and the header that goes with the first two. Whether axum's own 405, 400 and 415 come as JSON: look at how `/api` does it.
- `share_url` and `embed_url` are made in `features/sharing/`; `DBTABLESKETCH_PUBLIC_URL` is in the state. The level is AccessService's, the revision of a live diagram the one `GET /api/diagrams/{diagram_id}` answers.
- The rows T2's schema and T3 to T6 are other tasks: their lines come with their routes.
- WebMCP is planned beside `/v1` and MCP (MC-08, D35, #1311): it works in the open page with the person's session and never comes through this door. Nothing here changes for it.
- Hold your first push until the jobs on the starting commit have ended: they are the first run of part 2's tests on both databases. GitHub's runners are busy today, so that may take an hour.
- Begin with the check runs of `0847c17e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/api/` (new: `mod.rs`, `token_bearer.rs`, `route_rules.rs`, `routes.rs`, `dto.rs`, `handlers.rs`), `crates/dbtablesketch-server/src/features/api_tokens/service.rs`, `crates/dbtablesketch-server/src/routes.rs`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/v1_door.rs`, `crates/dbtablesketch-server/tests/v1_errors.rs`, `crates/dbtablesketch-server/tests/v1_diagram.rs` (new), `docs/plans/10-architecture.md`.

1. **`TokenBearer`**: `Authorization: Bearer`, then the person, place and scope, or 401 as AP-01.3 has it, one body for unknown, malformed, expired and revoked.
2. **`Allowed<Row>`** or as `RuledRouter` makes it easy: the scope of the row, before the handler runs.
3. **`GET /v1/diagrams/{diagram_id}`** with the fields of AP-03.1.
4. **Errors**: 404 and 405 with `Allow` as JSON, before setup 409, a failing port 500, no `Access-Control-` header also for `OPTIONS`.
5. **`v1_door.rs` walks through the router's table**, so a later route is tested without a change here.
6. **AP-03.3** with a live connection: a confirmed batch is in the next answer.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-01.3, AP-03.1 to AP-03.3 and AP-09.1 to AP-09.5 have Rust tests that name them, on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The app's pages, `/api` and the embeds answer as before: `router.rs` and `guards.rs` pass unchanged.
- Tick this part in README Status and rewrite README Handoff.
