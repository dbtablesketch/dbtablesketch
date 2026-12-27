# Part 1: Tokens on the server

## Goal

A token opens one diagram, read-only, and ends with everything that ends its session or the person's access.

## Read first

1. This plan's README.
2. D24 in `docs/plans/04-decisions.md`, Private embeds, with its sources.
3. SH-05, SH-03.3 and SH-01.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- The table `embed_tokens` (`token_hash`, `diagram_id`, `session_id`, `expires_at`) is there since migration 0012 and nothing writes it. `session_id` is the session's token hash and goes with the session; moving a diagram deletes its tokens (`places-and-folders`).
- Signing out, signing out everywhere, a new password and suspending delete rows of `sessions`. An expired session keeps its row until somebody uses it (SV-04.8), so the check of a token has to compare `expires_at` of both.
- `SessionService::authenticate` renews a session; `is_working(token_hash)` does not. `CurrentUser::session_token_hash` is there for a handler.
- `send_framing_and_robots_headers` in `routes.rs` decides by the path: `/embed/` already covers `/embed/d/`. `page_redirect` leaves every path below `/embed/` alone, and sends a signed-out visitor of any other page to `/login?next=<path and query>`, so `/connect-embed` needs no line there.
- `refuse_cross_origin_requests` guards writes; the reading is a `GET`. `answer_unless_held` answers `Cache-Control: no-cache`: an answer to a token should also say `private`.
- `ShareId` shows how 32 random bytes become text; look whether it can be shared with the token instead of written twice.

## Code

Files: `crates/dbtablesketch-server/src/features/embeds/` (new: `mod.rs`, `routes.rs`, `handlers.rs`, `service.rs`, `repository.rs`, `dto.rs`, `embed_token.rs`), `crates/dbtablesketch-server/src/infrastructure/db/embed_token_sql.rs` with both adapters, `crates/dbtablesketch-server/src/features/access/route_rules.rs`, `crates/dbtablesketch-server/src/routes.rs`, `crates/dbtablesketch-server/src/state.rs`, `crates/dbtablesketch-server/tests/embed_tokens.rs`, `crates/dbtablesketch-server/tests/shared_page_headers.rs`, `docs/plans/06-data-model.md`.

1. **`POST /api/diagrams/{diagram_id}/embed-tokens`**, row A1, no event: 201 with `token` and `expires_at` (now plus 8 hours). The level is judged in the transaction that writes. The same transaction deletes expired tokens, and keeps at most 20 for one session and diagram, the oldest go.
2. **`GET /api/embedded-diagrams/{diagram_id}`** with `Authorization: Bearer <token>`: the body of `SharedDiagramBody` with the document as it is now (batches in it, as `find_shared` has it), the `ETag` and 304. A session cookie alone does not open it.
3. **What it answers**, in this order: 401 `unauthenticated` without a token, or with one that is malformed, unknown, expired, or whose session has ended or expired or whose user is suspended; 404 `not_found` for another diagram than the token's; 404 when the person's level is none. All of it is one read, so nothing can change in between.
4. **No other route** takes the token: a test sends it to every route of `ROUTE_RULES`, `TEAM_ROUTE_RULES` and the others that need a user, and gets 401 from each.
5. **The page**: `GET /embed/d/<id>` answers the same bytes for a private, a public and an unknown id, with `frame-ancestors *`, no `X-Frame-Options` and `noindex`. `/connect-embed` answers the headers of every other page, signed in and signed out.
6. **The log**: a request with a token leaves neither the token nor its hash in it.

## Steps

1. `git pull` on `feat/private-embeds`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-05.2, SH-05.5, and the server's halves of SH-05.3, SH-05.4 and SH-05.6 have Rust tests on both databases, the times with the fake clock.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A test signs out, signs out everywhere, suspends, changes the password, takes the access away, moves nothing else, and reads with the token after each.
- Tick this part in README Status and rewrite README Handoff.
