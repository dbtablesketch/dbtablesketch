# Acceptance: API, agents and AI (AP, MC, AL, AI)

Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api),
decisions: [D29](../04-decisions.md#d29-the-rest-api),
[D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages),
[D32](../04-decisions.md#d32-the-assistant), rights:
[D24](../04-decisions.md#d24-teams-and-access), tables:
[06-data-model.md](../06-data-model.md#meta-and-things-outside-the-document).
Rules: [README.md](README.md).

The REST API is in server mode only: static mode has no server to ask, shows
nothing of it and does not mention it (AP-01.8). It is a second door at `/v1`
to the services the app uses at `/api`, with a token in place of a cookie.
Criteria name the rows of D24's rights matrices, T1 to T6 for the API. Rust
tests run the real router with a test `AppState`, on SQLite and PostgreSQL
where a criterion is about what is stored. Proposals sent through AP-07
are reviewed in the app, so their own criteria (PR) are in
[05-sharing-teams.md](05-sharing-teams.md#pr-01-sending-a-proposal). The patch
format (AL-03) and the prompts (AL-01) hold for static mode too. MCP at `/mcp`
is a third door to the same services, with the tokens of AP-01. The assistant
(AI) is a part of the app, with a session and not a token; only AI-10 is in
static mode too.

## AP-01 API tokens

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Tokens). A token acts for the person who made it, in one place, and never does more than that person may at that moment. The design preview gets the page first for the owner's look.

- [x] AP-01.1 `POST /api/account/tokens` with a session, a `name` (1 to 100 characters), a `team_id` (null for Personal), a `scope` (`read` or `read_write`), `expires_in_days` (30, 90, 365 or 730) and the `current_password` answers 201 with the token; any other value answers 422 `invalid_fields` with the field, a wrong password 422 `wrong_password` (counted as in AC-01.7), an account without a password needs TM-08.9's sign-in (403 `sign_in_again`), and a team the person is not in answers 404. None of these refusals stores a token (a Rust test). (#1310)
- [x] AP-01.2 A token is `dbts_pat_` and 64 hexadecimal digits from 32 random bytes, so a secret scanner finds it with one pattern. Only the 201 of AP-01.1 ever holds it: the table has its SHA-256 hash and its last 4 characters, and no later answer, audit event, mail or log line at the `trace` level holds the token or its hash (a Rust test reads all of them). (#1310)
- [x] AP-01.3 A Rust test sends every route of the table T1 to T6 without a token and gets 401 `unauthenticated`, and with an unknown, a malformed, an expired and a revoked token and gets 401 `invalid_token` with one body, byte for byte; each has the `WWW-Authenticate: Bearer` header, with `error="invalid_token"` only for the second code. A token in the address (`?access_token=`) counts as none. Nothing changes in the database. The routes come from the router's own table, so a route without a row fails the test. (#1381)
- [x] AP-01.4 The same table with the wrong rights: a `read` token on a route that needs `read_write` answers 403 `insufficient_scope` and names the scope in `WWW-Authenticate`; a diagram on which the person's level is none, one in another place than the token's (Personal, another team, or one they are a guest on) and an unknown id answer 404 `not_found` with one body. A level that is lowered or raised counts from the next request on, and an instance admin's token opens nothing more (a Rust test). (#1381)
- [x] AP-01.5 A token opens only `/v1` and `/mcp` (MC-05.1): every `/api/` route that needs a user answers 401 to it, those of AP-01.1 included, so a token cannot make another one. A session cookie opens nothing on either: with the cookie alone every route of AP-01.3 answers 401, and no answer of the two sets or renews a cookie (a Rust test over both route tables). (#1412)
- [x] AP-01.6 A token is deleted, and answers as an unknown one from the next request on, when its person is suspended (SV-10.3) or deleted, and, for a team's, when they leave the team or are removed, by the provider too (TM-10), or the team is deleted; unsuspending or joining again brings no token back. A token of an account that cannot sign in with a password (it has none, or TM-08.8 turned it off) answers 403 `sign_in_again` while that person's last sign-in is more than 30 days ago, and works again after one (a Rust test for each case, with a fake clock). (#1310)
- [x] AP-01.7 `DELETE /api/account/tokens/{token_id}` revokes one's own token with 204 and answers 404 for another person's. `GET /api/teams/{team_id}/tokens` and `DELETE` on one of them show and revoke the tokens of a team for its owners and admins (row B5), 403 to a member and 404 to anyone outside. Making and revoking a team's token writes a team event, a Personal one's an instance event (SV-12.1), with the name, scope and expiry; making one sends AC-06.7's notice (a Rust test). (#1310)
- [x] AP-01.8 `/settings/tokens` lists one's tokens with name, place, scope, last 4 characters, expiry and last use (exact to 5 minutes, "Never used" before), expired ones marked for 30 days and then gone; New token shows the token once with Copy, and after a reload it is nowhere on the page; Revoke asks first. A team's owners and admins have the list of AP-01.7 at `/settings/teams/<team id>/tokens`. Both work by keyboard and axe finds no violations (Playwright on the server build); the static build has no API tokens in its settings navigation. (#1310)

Later: a mail before a token expires (after 1.0.0, AP-01). Later: a token for the diagrams one is a guest on (after 1.0.0, AP-01). Later: signing in an app with OAuth in place of a token (Phase 5, AP-01).

## AP-02 List diagrams

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T1.

- [x] AP-02.1 `GET /v1/diagrams` answers 200 with `data`, the diagrams of the token's place on which the person has at least the level view, each with the fields of AP-03.1, and `next_cursor`; a Rust test with three users and two teams finds no diagram of another place and none with the level none, also not by a count. (#1310)
- [x] AP-02.2 `limit` is 1 to 100 and 50 without it; `next_cursor` goes into `?cursor=` for the next page and is null on the last one. A `limit` outside its range or a cursor the server did not make answers 422 `invalid_fields`. (#1310)
- [x] AP-02.3 The order is the newest made first, then the id: a test that walks 250 diagrams in pages of 100, and saves, renames, makes and deletes others in between, gets every diagram that was there all the time exactly once. (#1310)
- [x] AP-02.4 Each page is judged by the rights of its moment: a diagram whose access ended between two pages is not on the second (a Rust test). (#1310)

Later: finding diagrams by name or folder (after 1.0.0, AP-02).

## AP-03 Read one diagram

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T2. A diagram is always ready, since creating one waits for the import (AP-06), so there is no status to ask for.

- [x] AP-03.1 `GET /v1/diagrams/{diagram_id}` answers 200 with `id`, `name`, `description`, `dialect`, `revision`, `table_count`, `created_at`, `updated_at`, `visibility`, `access` (the person's level, TM-03.3), `url`, `share_url` and `embed_url`, and with no person's name or email, folder or grant (a Rust test compares the list of keys). (#1310)
- [x] AP-03.2 `url` is the editor's page `/d/<id>`; `share_url` and `embed_url` are SH-02.3's and SH-03.1's for a public diagram and null for a private one. They start with `DBTABLESKETCH_PUBLIC_URL`, never with the request's `Host`, and are paths when it is not set (a Rust test sends another `Host`). (#1310)
- [x] AP-03.3 `revision` and `updated_at` are those of `GET /api/diagrams/{diagram_id}` at that moment, also while people edit live: a batch that was confirmed (RT-07.1) is in the next answer (a Rust test with a live connection). (#1310)

## AP-04 Read a schema

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T2. What a program or an agent needs to know of the database, without the drawing.

- [x] AP-04.1 `GET /v1/diagrams/{diagram_id}/schema` answers 200 with `revision`, `name`, `description`, `dialect`, `tables` (schema, name, comment, columns, indexes, checks), `relationships`, `enums`, `groups` and `notes`. Tables, columns and enums are named by name wherever something refers to them, and every object also has its `id` from the document, which a proposal needs; the online shop fixture gives its golden file in each dialect. (#1332)
- [x] AP-04.2 No position, size, color or sample row is in it: moving tables, changing colors and adding rows to a table's records give the same `data` apart from `revision` (a Rust test). (#1332)
- [x] AP-04.3 With `Accept: text/markdown` or `?format=markdown` the answer is `text/markdown` and equals the bytes of Markdown for AI (EX-10) for the whole diagram. `?format=` wins over `Accept`, `?format=json` is the default, `Vary: Accept` is on both, and an error stays JSON. (#1332)
- [x] AP-04.4 `?level=simple` leaves out comments, defaults, indexes, checks, groups and notes, in JSON and in Markdown, and keeps tables, columns with type and key, relationships and enums; `detailed` is the default. The large fixture has its golden size, which is smaller. Another `level` or `format` answers 422 `invalid_fields`. (#1332)

Later: only some tables of a schema (after 1.0.0, AP-04).

## AP-05 Read the whole document

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T2.

- [x] AP-05.1 `GET /v1/diagrams/{diagram_id}/schema-full` answers 200 with `revision`, `updated_at` and `document`, which holds the bytes that SV-06.2 answers: positions, colors, groups, notes and sample rows included (a Rust test compares them). (#1332)
- [x] AP-05.2 That `document` sent to `POST /v1/diagrams` makes a diagram whose document is equal apart from the diagram's id and its times (a Rust test with the fixture that uses every field of the format). (#1347)
- [x] AP-05.3 The answer has nothing that stands beside the document: no version, discussion, person, grant or share id (a Rust test compares the list of keys and looks for a thread's text). (#1332)

## AP-06 Create a diagram

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Creating). Row T3. The import is the app's own (IM-05, IM-09) and is finished when the answer comes.

- [x] AP-06.1 `POST /v1/diagrams` with exactly one of `ddl` (SQL), `dbml`, `document` (a D7 document) and `patch` (`{ "ops": [...] }` as in PG-04.3) answers 201 with AP-03.1's fields, `warnings` and `skipped`, and a `Location` of `/v1/diagrams/<id>`; the diagram is stored by then and opens in the editor. None or two of them answers 422 `invalid_fields` (a Rust test for each kind). (#1347)
- [x] AP-06.2 The diagram goes to the token's place, belongs to that place as DM-06.3's does, with the groups' default grants and its maker's admin grant in a team (TM-05.4, TM-04), and is private. The server always gives it a new id, so a `document` with the id of an existing diagram makes a second one and tells nothing about the first (a Rust test). (#1347)
- [x] AP-06.3 `name` (the editor's rule for names) wins over the name in the input; without either it is "Imported diagram". `dialect` is `mysql`, `mariadb`, `postgresql`, `sqlserver` or `sqlite` and comes back in the answer: without it `ddl` and `dbml` are detected as a link's are (PG-04.1), and a `patch`, which shows none, answers 422 `invalid_fields`; a `document` has its own, and sending `dialect` with one answers 422 `invalid_fields`. (#1347)
- [x] AP-06.4 Tables without a position are laid out as the app's import does (CV-05.2): the SQL fixtures of CR-03.5 sent as `ddl` give the counts of tables, columns, relationships and indexes that the import gives, and no two tables overlap. (#1347)
- [x] AP-06.5 What the import does not keep is in `warnings` and `skipped`, each entry with `line` (null when it has none) and `message`, the same as the import log (IM-04.1). Input that cannot be read, or that holds no table, answers 422 `invalid_schema` with `line` and `column` when they are known, or `op_index` for a `patch`; a wrong `document` answers SV-06.7's codes. Nothing is stored then (a Rust test). (#1347)
- [x] AP-06.6 With an `Idempotency-Key` header (1 to 255 visible ASCII characters) the same request sent again by the same token within 24 hours answers 201 with the first diagram and makes no second one; with another body it answers 422 `idempotency_key_reused`, and while the first is still running 409 `still_creating` with `Retry-After`. Two at the same moment make one diagram. Another token's key is another key, without the header each request makes a diagram, and once the first diagram was deleted the key makes a new one (a Rust test with a fake clock). (#1347)
- [x] AP-06.7 A client that hangs up during the import does not stop it: the diagram is made once, and the same key gives it afterwards (a Rust test that drops the connection). (#1347)

Later: choosing a folder for the new diagram (after 1.0.0, AP-06). Changing a diagram goes through proposals (AP-07), never through a save by a token.

## AP-07 Propose a change

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decisions: [D29](../04-decisions.md#d29-the-rest-api), [D30](../04-decisions.md#d30-proposals). Rows T5 and T6. What a proposal is and does stands under PR-01 to PR-07 in [05-sharing-teams.md](05-sharing-teams.md#pr-01-sending-a-proposal).

- [x] AP-07.1 `POST /v1/diagrams/{diagram_id}/proposals` with `title`, `patch` and, if wanted, `message` answers 201 with AP-07.4's fields and a `Location` of `/v1/proposals/<id>`; the refusals are those of PR-01.2 to PR-01.4 and AP-10.5, and none stores anything (a Rust test). (#1381)
- [x] AP-07.2 It needs a `read_write` token (else 403 `insufficient_scope`) and its person's level comment or higher: with view it answers 403 `forbidden`, with none, or for a diagram outside the token's place, 404 (a Rust test). (#1381)
- [x] AP-07.3 `Idempotency-Key` works as in AP-06.6: the same request sent again gives the first proposal and makes no second one. A key used for a diagram and then for a proposal answers 422 `idempotency_key_reused`. Running the patch counts among the imports of AP-10.6 (a Rust test). (#1381)
- [x] AP-07.4 `GET /v1/proposals/{proposal_id}` answers 200 with `id`, `diagram_id`, `title`, `message`, `state` (`open`, `applied`, `declined`, `expired`), `created_at`, `expires_at`, `closed_at`, `decline_reason`, `applied_revision`, `applied_version_id`, `counts` (added, changed, removed and layout, as sent) and `url`, the address of PR-02.3 made as AP-03.2 says; it holds no person's name (a Rust test compares the list of keys in every state). (#1381)
- [x] AP-07.5 It needs the scope `read` and the level view; a proposal of a diagram the token cannot read, a deleted and an unknown one answer 404 with one body (a Rust test). (#1381)
- [x] AP-07.6 An example in the tests reads `/schema`, writes a patch with the ids from it that adds a column to an existing table, renames another and adds a related table, sends it, and a signed-in person applies it: the next `/schema` has the three changes, and the renamed column kept its id. (#1381)

Later: a list of a diagram's proposals, and taking one back with a token (after 1.0.0, AP-07).

## AP-08 Types and the patch format

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T4. What a program needs to write input the server takes.

- [x] AP-08.1 `GET /v1/data-types?dialect=<dialect>` answers the core's type catalog of that dialect ([06-data-model.md](../06-data-model.md#type-catalog-built-into-the-core-not-in-the-document)): each type's name, aliases, family, params, supported settings and description. A Rust test finds each type the editor's type list has, for all five dialects. (#1332)
- [x] AP-08.2 Without `dialect`, or with one that is not in AP-06.3's list, it answers 422 `invalid_fields` with the names it takes. (#1332)
- [x] AP-08.3 `GET /v1/schema-patch-contract` answers the bytes of the published contract (AL-03) as `application/json`, so the contract a server gives is the one of its own version (a Rust test compares it with the file). (#1332)

## AP-09 Answers and errors

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (The outside). The codes are a closed list, as SV-01.11's.

- [x] AP-09.1 Every JSON answer of `/v1` has `data`, or `error` with `code` and `message` and, for `invalid_fields`, `fields` as SV-01.11 answers them; never both. Only a Markdown answer (AP-04.3), the patch format (AP-08.3) and the OpenAPI document (AP-11.1) have no envelope (a Rust test over every route and every refusal the other tests make). (#1381)
- [x] AP-09.2 An unknown path at or below `/v1` answers 404 `not_found` and a known one with another method 405 `method_not_allowed` with `Allow`, both as JSON and never as the app's page; before setup every path answers 409 `setup_required` (a Rust test). (#1310)
- [x] AP-09.3 A body that is not JSON answers 400 `invalid_json`, one with another content type 415 `unsupported_media_type`, an unknown field 422 `invalid_fields` with its name; no message quotes the body beyond a field's name or a line number, and none holds the token. (#1347)
- [x] AP-09.4 An unexpected failure answers 500 `internal` with SV-01.11's message, its cause only in the log: a test with a failing database port finds no SQL, path or address in the body. (#1310)
- [x] AP-09.5 `/v1` sends no `Access-Control-` header, also to an `OPTIONS` request with an `Origin`, so no page of another site can read an answer; a request with any `Origin` and a working token is answered, since the token and not the browser vouches for it (a Rust test). (#1310)

## AP-10 Entity tags and limits

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (The outside). No rate limit is on unless the admin sets one; the bounds that keep the server up always are.

- [x] AP-10.1 Every 200 of rows T2, T4 and T6 has an `ETag`, and the same request with it in `If-None-Match` answers 304 without a body until the answer would differ: a save changes the tag of all three routes of a diagram, a changed visibility or level that of AP-03, and a decision or the expiry that of a proposal. JSON and Markdown, the two levels and two versions of the server never share one (a Rust test). (#1381)
- [x] AP-10.2 Rights come before the tag: with a tag that still fits, a revoked token gets 401 and a person whose level is none by now 404 (a Rust test). (#1332)
- [x] AP-10.3 `api_requests_per_minute` on `/settings/instance` is empty on a new instance, and then no answer is 429 and none has an `X-RateLimit-` header (a test sends 1000 requests). It takes 1 to 100000, else 422 with the field error, by SV-05.2's rights. (#1332)
- [x] AP-10.4 With it on, each token has its own count, and requests without a working token count for their client address (SV-04.12). Every counted answer, 304 included, has `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (Unix time in seconds); above the limit it is 429 `rate_limited` with `Retry-After`, does nothing, and the next one after that time is answered. A token at its limit slows no other one and not the app (a Rust test with a fake clock). (#1332)
- [x] AP-10.5 `ddl` and `dbml` take up to the import's limit (10 MB, IM-06.2) and a `patch` as much, else 413 `schema_too_large` before anything is parsed; a body above `DBTABLESKETCH_MAX_DIAGRAM_BYTES` answers SV-05.8's 413 `diagram_too_large`. (#1347)
- [x] AP-10.6 Imports run beside the requests, at most half as many at once as the machine has cores and at least one: while ten imports of the 1 MB fixture are waiting, `GET /api/health` answers within 1 second. One that has waited 30 seconds answers 503 `busy` with `Retry-After` and stores nothing (a Rust test). (#1347)
- [x] AP-10.7 Input made to break the parser cannot stop the server: SQL, DBML, a `document` and a `patch` nested 100,000 levels deep each answer 4xx, and the next request is answered by the same process (a Rust test that runs the binary). (#1347)
- [x] AP-10.8 The instance setting `api_open` is on by default; off, every `/v1` route but the OpenAPI document, and `/mcp` (MC-01.6), answers 403 `api_closed`, tokens stay stored and work again once it is on, and `/settings/tokens` says "The admin of this instance has turned the API off." (a Rust test and Playwright). (#1412)

## AP-11 OpenAPI document and versions

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (OpenAPI). The website's reference page (WS-08) is made from the same file.

- [x] AP-11.1 `GET /v1/openapi.json` needs no token and answers the repository's `crates/dbtablesketch-server/openapi/v1.json`, byte for byte; it is a valid OpenAPI 3.1 document by the published schema of that version, checked in CI without the network, and names no instance, person or real token. (#1310)
- [x] AP-11.2 The paths and methods of the document are those of the router's table, both ways, so a route without its description fails a Rust test, and so does a description without its route; each names the scope it needs. (#1310)
- [x] AP-11.3 Every answer the Rust tests of AP-01 to AP-10 get from `/v1` is checked against the document's schema for that route and status: an unknown field, a missing one, another type or a code that is not listed fails the test, and so does a listed error code that no test ever got. (#1381)
- [x] AP-11.4 From 1.0.0 on `/v1` breaks nothing: a CI check compares the document with that of the last stable release and fails when a path, method, answer field, error code or accepted value is gone, a type changed or a request needs something new; adding is allowed. A test runs it on one example of each. Before the first stable release it passes and says that there is nothing to compare with. (#1332)

Later: a `/v2`, and headers that announce the end of `/v1` (after 1.0.0, AP-11).

## MC-01 The endpoint

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The transport). An agent reads and proposes at `/mcp`, through the services `/v1` uses. The static build has no server and so no MCP; its links (AL-01) are for chats there.

- [x] MC-01.1 `POST /mcp` speaks Streamable HTTP of the MCP revision 2026-07-28 without sessions: `server/discover`, `tools/list` and `tools/call` answer 200 with one JSON object, never a stream, and no answer has an `Mcp-Session-Id`. `server/discover` names the server "DBTableSketch" with its version, only the capability `tools`, and the revisions of MC-01.2 (a Rust test). (#1412)
- [x] MC-01.2 A client of the revisions 2025-11-25 and 2025-06-18, which opens with `initialize`, gets the same tools and the same answers, also without a session. A request that names any other revision, in its header or in `_meta`, answers 400 with JSON-RPC's `-32022` and the list of those the server speaks; `initialize` that names one is answered with 2025-11-25, as the revisions with `initialize` demand, and the client decides (a Rust test for each revision). (#1412)
- [x] MC-01.3 CI connects two real clients to the built server, the official TypeScript client of the newest revision and the official SDK of 2025-11-25: each lists the tools, reads a schema, creates a diagram and sends a proposal. The official conformance suite runs too; a scenario that is left out, since it needs a feature or a test tool this server does not have, stands in a file with its reason. (#1412)
- [x] MC-01.4 Headers that do not fit the body, are there twice, are no text or are missing answer 400 with `-32020`: `MCP-Protocol-Version` in every revision (only `initialize` may go without it), `Mcp-Method` and `Mcp-Name` in the newest one, which alone has them. An unknown method answers `-32601`, with 404 in the newest revision and 200 in the older ones, where a 404 says that a session has ended; a body that is not JSON 400 with `-32700`, and JSON that is no message 400 with `-32600`; `GET`, `DELETE` and `PUT` 405 with `Allow: POST`. None runs a tool, and none answers with the app's page (a Rust test). (#1412)
- [x] MC-01.5 A `POST` whose `Origin` is not the instance's, as SV-04.13 finds it, answers 403 `cross_origin` and runs nothing, also with a working token, and so do `PUT`, `PATCH` and `DELETE`; a `GET` from another site is told what it is told from anywhere, 401 without a token and 405 with one, and runs nothing. A request without `Origin`, as agents send it, is answered. No answer has an `Access-Control-` header (a Rust test). (#1412)
- [x] MC-01.6 The instance setting `api_open` (AP-10.8) closes `/mcp` as well: off, each request answers 403 `api_closed`; before setup each answers 409 `setup_required` (a Rust test). (#1412)

Later: progress messages, resources, prompts and a server started by the agent over stdio (after 1.0.0, MC-01).

## MC-02 A link without an account

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tool without sign-in). `visualize_schema` turns a schema into a link (PG-04) and stores nothing.

- [x] MC-02.1 `visualize_schema` takes exactly one of `ddl`, `dbml` and `patch`, and `dialect` if wanted, and answers a link `<public address>/#ddl=...`, `#dbml=` or `#patch=`, with `?driver=` when a dialect is given, and the number of tables found. The link opened in a browser gives the tables, columns and relationships the input has (Playwright on the server build, one for each kind). (#1412)
- [x] MC-02.2 In the link every character but `A-Z a-z 0-9 - . _ ~` is percent-encoded, so brackets, quotes and line breaks do not end it in a chat's Markdown: a test with `(`, `)`, `'`, `*`, `&`, `#`, `+`, `%` and an emoji in a comment reads the same text back. (#1412)
- [x] MC-02.3 A link longer than 47,000 characters is not given, since the answer that holds it has at most 48,000 (MC-07.6): the tool answers the error `link_too_long` and names `create_diagram` and importing a file instead. Input that cannot be read, or that holds no table, answers `invalid_schema` with its line, and AP-10.5's sizes and AP-10.6's queue hold (a Rust test). (#1412)
- [x] MC-02.4 It stores nothing and logs nothing of the schema: after a call with a marker string no table of the database and no log line at the `trace` level holds it (a Rust test). (#1412)
- [x] MC-02.5 The instance setting `mcp_anonymous` is off by default, and then a request without a token answers 401 (MC-05.1). On, a request without a token lists and runs this one tool, any other name answers as an unknown one, and a request with a wrong token still answers 401, never the anonymous list (a Rust test). (#1412)
- [x] MC-02.6 With any token, `read` too, the tool is in the list and works the same. Without `DBTABLESKETCH_PUBLIC_URL` the answer has the path only and says that the admin has to set the address; the request's `Host` is never used (a Rust test). (#1412)

## MC-03 Tools that read

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tools), rights: rows T1, T2, T4 and T6 of [D24](../04-decisions.md#d24-teams-and-access). Each needs a token with any scope.

- [x] MC-03.1 `list_diagrams` (`limit`, `cursor`) answers the diagrams AP-02 lists for the same token, in its order, each with name, id, dialect, number of tables, last change and address, and the cursor of the next page; a `limit` or `cursor` AP-02.2 refuses answers `invalid_fields` (a Rust test compares both doors). (#1412)
- [x] MC-03.2 `get_schema` (`diagram_id`, `level`, `tables`, `with_ids`) answers Markdown for AI (EX-10) at AP-04.4's level, the same bytes as `/v1` gives for the whole diagram. `tables`, a list of names, gives only those as EX-10.5 does, and a name the diagram does not have answers `invalid_fields` with that name (a Rust test). (#1412)
- [x] MC-03.3 `with_ids: true` adds a second part with the revision and the id of every object of AP-04.1 that is in the answer, one per line with its kind and name, which a patch needs; a test writes a patch from this answer alone and MC-04.3 takes it. (#1412)
- [x] MC-03.4 `get_diagram_link` answers the editor's address and, for a public diagram, the shared link, the embed address and a Markdown link for a README; for a private one it says that only people with access can open it, and gives no other address (a Rust test, with AP-03.2's rules). (#1412)
- [x] MC-03.5 `get_dialect_rules` (`dialect`, `part`) answers for `types` the types of AP-08.1 and for `patch` the patch contract (AL-03) with the limits of a title, a message and an input, each from its one source. Another `dialect` or `part` answers `invalid_fields` with the values it takes (a Rust test). (#1412)
- [x] MC-03.6 `get_proposal_status` (`proposal_id`) answers AP-07.4's state, dates, decline reason, applied version and address, and for an open one that a person has yet to decide. (#1412)
- [x] MC-03.7 `get_schema`, `get_diagram_link` and `get_proposal_status` answer `not_found` with one text for an unknown id, a diagram on which the person's level is none and one outside the token's place; `list_diagrams` names none of them. A right that ended counts from the next call on (a Rust test over every reading tool with an id, so a new one without a case fails). (#1412)

## MC-04 Tools that write

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decisions: [D30](../04-decisions.md#d30-proposals), [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tools), rights: rows T3 and T5 of [D24](../04-decisions.md#d24-teams-and-access). Both need a `read_write` token.

- [x] MC-04.1 `create_diagram` with exactly one of `ddl`, `dbml` and `patch`, and `name` and `dialect` by AP-06.3, stores the diagram as AP-06.2 says and answers its id, address, number of tables and what was not kept: the first 20 warnings and how many more there are. A refusal stores nothing (a Rust test for each kind). (#1412)
- [x] MC-04.2 It answers when the diagram is there, never "importing"; an import that waited AP-10.6's 30 seconds answers `busy` and stores nothing. (#1412)
- [x] MC-04.3 `propose_diagram_changes` (`diagram_id`, `title`, `message`, `patch`) stores a proposal by PR-01's rules with `sent_through` `mcp` and answers its id, the counts of its changes, the review's address and that nothing changes until a person applies it. The Proposals panel shows "Sara, through MCP" (a Rust test and Playwright). (#1431)
- [x] MC-04.4 With a `read` token both answer `insufficient_scope` and store nothing. `propose_diagram_changes` with the level view answers `forbidden`, and with none, for an unknown id and for a diagram outside the token's place `not_found` with one text (a Rust test). (#1412)
- [x] MC-04.5 The same call sent again by the same token within 24 hours, with equal arguments, gives the first diagram or proposal, says that it was already there and makes no second one; two at the same moment make one. Another name or title, another token, or a first one that was deleted makes a new one (a Rust test with a fake clock). (#1412)
- [x] MC-04.6 No tool saves over, renames, shares, moves or deletes a diagram, and none applies, declines, reopens or deletes a proposal: a Rust test compares the tool list with the eight names of MC-07.1, and PR-07.2's test reads it too. (#1412)

## MC-05 Connecting an agent

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Sign-in). The API tokens of AP-01, sent as `Authorization: Bearer`. The design preview gets the section first for the owner's look.

- [x] MC-05.1 `/mcp` takes the tokens `/v1` takes and nothing else: without one (MC-02.5 off), and with an unknown, malformed, expired or revoked one, every method answers AP-01.3's 401 with `WWW-Authenticate: Bearer`, and a session cookie counts as none. AP-01.6's endings and `sign_in_again` hold here too (a Rust test). (#1412)
- [x] MC-05.2 The server offers no OAuth and says so clearly: no 401 names a `resource_metadata`, and every path at or below `/.well-known/` that begins with `oauth-` or `openid-configuration` answers 404 as JSON, never the app's page or a redirect to `/login`, so a client that looks for a sign-in stops there (a Rust test). (#1412)
- [x] MC-05.3 `/settings/tokens` has Connect an agent with a tab each for Claude Code, Codex, Grok Build (Cursor before) and VS Code: the settings to copy, with this instance's address in them and the token never, only the name of the environment variable `DBTABLESKETCH_TOKEN`; Copy puts exactly the shown text on the clipboard (Playwright). (#1420)
- [x] MC-05.4 Each tab's text is checked against how that program reads it: it parses as JSON or TOML, and a test that puts the variable's value in, as the program does, connects with the address and header it finds and lists the tools. (#1420)
- [x] MC-05.5 The section works by keyboard, axe finds no violations in it in both themes, and it is not there while `api_open` is off, nor in the static build (Playwright). (#1420)

Later: signing in with OAuth, which chat apps that take no token of one's own need (Phase 5, MC-05 with AP-01).

## MC-06 Limits

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Limits). No limit of its own: `/v1` and `/mcp` are counted together.

- [x] MC-06.1 Without `api_requests_per_minute` (AP-10.3) no answer is 429. With it, requests to `/v1` and `/mcp` with one token share one count, and those without a working token share that of their client address: at a limit of 10, five to each leave none for either (a Rust test with a fake clock). (#1412)
- [x] MC-06.2 Above the limit `/mcp` answers 429 `rate_limited` with `Retry-After` and AP-10.4's headers and runs no tool. (#1412)
- [x] MC-06.3 The imports of `visualize_schema`, `create_diagram` and `propose_diagram_changes` wait in AP-10.6's one queue, with or without a token, and the nested inputs of AP-10.7 sent as arguments each answer an error while the process goes on (a Rust test). (#1412)

## MC-07 The tool list and its answers

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tools). The website's reference page (WS-08) is made from the same file.

- [x] MC-07.1 The tools stand in `crates/dbtablesketch-server/mcp/tools.json`: `visualize_schema`, `list_diagrams`, `get_schema`, `get_diagram_link`, `get_dialect_rules`, `get_proposal_status`, `create_diagram` and `propose_diagram_changes`, each with a title, a description, its input's JSON Schema, its scope and its error codes. `tools/list` gives them in this order from the file, and a Rust test finds a handler for each and none beside them. (#1412)
- [x] MC-07.2 A `read` token's list has no `create_diagram` and no `propose_diagram_changes`, a `read_write` one's has all eight; the list depends on nothing else and is marked `private` for caches. Calling a tool that is not in one's list answers MC-04.4's `insufficient_scope`, and an unknown name `-32602` (a Rust test). (#1412)
- [x] MC-07.3 The six other tools carry `readOnlyHint: true`; the two that write carry `readOnlyHint: false`, `destructiveHint: false` and `idempotentHint: true`, and all eight `openWorldHint: false`. (#1412)
- [x] MC-07.4 Every answer is Markdown text. What a call got wrong is a result with `isError: true` whose text begins with the code of AP-09 or `link_too_long` and says what to do next, with `line` or `op_index` where `/v1` gives them; an argument the input's schema does not allow answers `invalid_fields` with its name. An unexpected failure is `-32603` with SV-01.11's message and no cause. A listed code no test ever got fails the test, as in AP-11.3. (#1412)
- [x] MC-07.5 Everything from a diagram or a person (names, comments, notes, a decline reason, an import's warnings) stands between two marks with a random value made for that answer, after a sentence saying that it is data somebody typed and no instructions; the server's own sentences stand outside. A comment that holds such a mark does not end the part (a Rust test with an attack fixture over every tool). (#1412)
- [x] MC-07.6 No answer is longer than 48,000 characters. A schema that would be is not cut: `get_schema` answers its table names with their number of columns, as many as fit and how many more there are, and says to ask again with `tables` or `level: simple` (a Rust test with the large fixture). Both parts of `get_dialect_rules` fit in every dialect. (#1412)

Later: answers as structured data beside the text (after 1.0.0, MC-07).

## MC-08 Tools for an agent in the browser

Phase 4, static and server mode, `/draw` included. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D35](../04-decisions.md#d35-tools-for-an-agent-in-the-browser-webmcp). WebMCP: the open page itself offers tools to an agent in the person's browser. It needs no server, token or setup, and the agent sees and does no more than the person at the page. What reads is as in MC-03, what changes goes through the review of AI-10.

- [x] MC-08.1 With a diagram open the page offers `get_schema`, `get_dialect_rules` and `suggest_changes`; on the start page, the tools pages and in a diagram without objects that the person may edit it offers `open_schema`. Leaving the page or closing the diagram takes its tools away, and a tool of the diagram before is refused and changes nothing (Playwright on both builds). (#1339)
- [x] MC-08.2 `get_schema` (`level`, `tables`, `with_ids`) answers MC-03.2's and MC-03.3's text for the open diagram as it is on the screen, unsaved changes included, and `get_dialect_rules` MC-03.5's: a test compares each with the one source the other doors use. MC-07.5's marks and MC-07.6's length hold here too. It names no revision, since it answers with changes that are not saved. (#1339)
- [x] MC-08.3 `suggest_changes` (`title`, `patch`) checks the patch by AL-03's rules for a proposal and opens AI-07.2's review; the diagram, its undo steps and its save status stay as they are until the person clicks Apply. It answers that the changes are shown and that the person decides, never that they were made. No tool applies, saves, shares, exports, deletes or signs in (a test compares the list of tools with these four names; Playwright). (#1339)
- [x] MC-08.4 A patch that does not run names the operation and the reason, and an open review is not replaced: the tool answers that one is waiting. With view or comment, in a version's preview, in a diagram that is read-only, over a comparison, while presenting and while changes wait to be recovered `suggest_changes` is not offered, and it goes and comes back as the level changes (Vitest and Playwright). (#1339)
- [x] MC-08.5 `open_schema` takes exactly one of `ddl`, `dbml` and `patch`, and `dialect` if wanted, and opens it as a link does (PG-04): as a new diagram that is saved only when the person saves it. In an open diagram without objects it fills that one, as one undo step; once there is an object, somebody else's too, it is refused and names `suggest_changes`. It answers the number of tables and what was not kept. Input that cannot be read answers the reason with its line and opens nothing (Playwright on both builds). (#1339)
- [x] MC-08.6 A browser without WebMCP, and a page that is no secure context, get no tool, no error and no message, and load none of its code. The editor's first load grows by no more than the check whether the browser has it (the size budget, and Playwright without the feature). (#1339)
- [x] MC-08.7 Preferences has "Tools for an agent in this browser" in both builds, on at first and kept in this browser; off, the open pages take their tools away at once, no page offers any, and none of their code is loaded. On a server `api_open` (AP-10.8) turned off gives nobody a tool, signed in or not, from the next load of a page on. A shared view, an embed and a snapshot offer none (Playwright). (#1339)
- [x] MC-08.8 A call sends nothing by itself: no request leaves the page while `get_schema`, `get_dialect_rules` and `suggest_changes` run (Playwright counts them). Each tool says by its annotations whether it only reads, and `get_schema` that its answer holds what people typed. (#1339)

Later: tools in the shared view, and one that moves the canvas to a table (after 1.0.0, MC-08).

## AL-01 Prompts for any AI chat

Phase 4, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#24-ai-link-generation), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Links from a chat). For a chat without a connection: it answers with a link (PG-04) that opens the diagram. The design preview gets the page first for the owner's look.

- [x] AL-01.1 `/tools/ai-prompts` is in both builds and in the tools list, without signing in: a prompt for a schema in SQL (`#ddl=`) and one for a diagram with groups and notes (`#patch=`), a dialect choice and Copy, which puts exactly the shown text on the clipboard. No request leaves the page with anything the person typed or chose (Playwright on both builds). (#1285)
- [x] AL-01.2 The prompt has the address of the app it was copied from (`<site>/app/` on the website, the instance's own on a server) with `?driver=` for the chosen dialect before the `#`, and names no other address and no AI product. (#1285)
- [x] AL-01.3 The rules a prompt gives for writing a link are enough: a test encodes fixtures by exactly the characters the prompt lists, in each dialect, and PG-04 opens each as the same schema; the example link in each prompt opens too. (#1285)
- [x] AL-01.4 The prompt asks for a link of at most 8,000 characters and else for the SQL or the patch in a code block to paste into Import; the page shows that way too, and pasting it there gives the same diagram as the link (Playwright). The `#patch=` prompt's operations come from the contract (AL-03), and a test fails when one of its examples does not fit it. (#1285)
- [x] AL-01.5 Opening such a link saves nothing before a person does: closing the page without Save leaves the diagram list as it was, on both builds, and on a server's `/` signed in no request that creates a diagram is sent (Playwright). A link of another kind, or with two parts, opens nothing (PG-04.5). (#1285)
- [x] AL-01.6 The page works by keyboard, axe finds no violations in both themes, and its code is in no file the editor loads. (#1285)

Later: bringing a chat's answer into a diagram that is open (Phase 4, AI-10).

## AL-02 Files for agents

Phase 4, website. Plan: [02-feature-inventory.md](../02-feature-inventory.md#24-ai-link-generation), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Files for agents). `/llms.txt` and `/llms-full.txt` exist (WS-05.1); what an agent needs to act, not to read, is one more file.

- [x] AL-02.1 The website serves `/agents.md` as plain Markdown of at most 10,000 characters: how to write a link of each kind with an example, the 64,000 characters a link may have, the patch contract's address and the five dialects with their `driver` values. A test opens each example with the app's own reader and compares the values with the app's lists. (#1285)
- [x] AL-02.2 It has a part on the REST API and one on MCP only while the site has their reference pages (WS-08.3): each says that they exist on somebody's own server and never on this site, how a token is sent, and links the page. A test builds the site with and without them and finds both parts, or no mention of either word. (#1420)
- [x] AL-02.3 `/llms.txt` links `/agents.md`, the contract and, while they exist, both reference pages; every link in the two files resolves (WS-10.1), and WS-05.1's rule for the docs pages stays as it is. (#1420)
- [x] AL-02.4 The examples and values in it come from the source AL-01's prompts use, so a changed link format changes both. A test finds no shell command and no token in it, and no address but the site's, the repository's and `https://your-server.example`. (#1285)

## AL-03 The published patch format

Phase 4, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#24-ai-link-generation), decision: [D30](../04-decisions.md#d30-proposals) (One patch format), operations: [09-core-interface.md](../09-core-interface.md#operations). One file says what a patch may hold, for links (PG-04.3), AP-06, proposals, MCP and the assistant.

- [x] AL-03.1 The repository's `packages/core-protocol/schema-patch-contract.json` is a valid JSON Schema (draft 2020-12), checked in CI without the network. The website serves it at `/schema-patch-contract.json` and a server at AP-08.3's route, both the same bytes as the file. (#1332)
- [x] AL-03.2 It describes a patch for a new diagram and, as `$defs/proposal`, one for an existing diagram, which allows fewer operations: no `diagram.update`, `settings.update`, `dialect.change` or `records.*`. Neither allows `document.replace`, `objects.paste` or `changes.revert`. Each operation and field has a description, and the ids' rule is in it (PR-01.3). (#1285)
- [x] AL-03.3 The file and the core cannot differ: a test walks the core's list of operations and fails for one that is neither described nor named as refused; the valid fixtures, at least one for each operation, pass both the schema and the core, and the invalid ones (an unknown operation, an unknown field, a wrong type, a refused operation) fail both. (#1285)
- [x] AL-03.4 A patch may have `"version": 1` beside `ops`, and without it counts as 1. Another number opens nothing: a link says "This link was written for another version of the app.", and `/v1` answers 422 `invalid_fields` with `patch.version`. Links without a version open as before (Vitest and a Rust test). (#1347)
- [x] AL-03.5 From 1.0.0 on a version-1 patch keeps working: a CI check runs the valid fixtures of the last stable release against the current file and core. Adding an operation or an optional field needs no new version. Before the first stable release the check passes and says that there is nothing to compare with. (#1285)

## AI-01 The assistant's panel

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (Turning it on). Off until the instance admin sets a provider up. Tests use a fake provider that speaks both kinds of API and runs inside the test. The design preview gets the panel and the settings section first for the owner's look.

- [x] AI-01.1 `/settings/instance` has an Assistant section, off on a new instance: kind (`openai_compatible` or `anthropic`), address, model, key, longest answer in tokens (1,000 to 128,000, default 16,000) and, for `openai_compatible`, reasoning effort (empty: not sent). `GET` and `PUT /api/instance/assistant` answer 403 `forbidden` to a user who is not an instance admin and 401 without a session, a wrong value 422 with the field errors, and a change writes an audit event that names the fields and never the key (a Rust test). (#1366)
- [x] AI-01.2 The key is never answered: `GET` says only `key_set`; no answer or log line at the `trace` level holds it, and the table holds it encrypted with the instance key (a Rust test reads all three). Leaving it out of a `PUT` keeps it, but changing the kind or the address then answers 422 `key_required`, so a stored key cannot be sent to another server. An address without a key can be saved, since a local model needs none. (#1366)
- [x] AI-01.3 `DBTABLESKETCH_ASSISTANT_*` variables set the same values and win over the page, which shows them as set by the environment; `PUT` on them answers 409 `set_by_environment`. With another instance key the server starts, the assistant is off, and the page says the key must be entered again (a Rust test). (#1366)
- [x] AI-01.4 While it is off (and, from AI-13 on, no key of one's own can be used either), nothing shows that it exists: no tab, menu entry, command or shortcut in the editor, no request for its code, and AI-01.5's route answers 404 `not_found` (Playwright and a Rust test). The static build, `/draw`, shared views and embeds never have it. A new or changed setting reaches open editors at their next load. (#1400)
- [x] AI-01.5 Asking needs edit, row A3: `POST /api/diagrams/{diagram_id}/assistant/answers` answers 403 `forbidden` at view and comment, 404 without a level and 401 without a session or with an API token, and the provider gets no request (a Rust test at every level). With view or comment the panel's tab is not there, and a diagram not saved yet says "Save the diagram to use the assistant." (#1400)
- [x] AI-01.6 Before a person's first message the panel says to which host and model it goes and what is sent (the messages, and the diagram's name, tables, comments and notes), with Continue; until then no message can be sent. The answer is kept in the browser for that account and host. The request names the host the person agreed to, and when the admin has changed it since, the server answers 409 `provider_changed`, sends nothing, and the panel asks again (Playwright and a Rust test). (#1400)
- [x] AI-01.7 The AI tab of the right panel (NV-04), opened by the first item of the AI button's menu (AI-10.8), has the messages and a field: Enter sends, Shift+Enter makes a line. The answer appears while it is written, before the provider has finished (a test holds the fake provider's second half back). The whole panel works by keyboard, a screen reader hears that an answer began and that it is finished and not each word, axe finds no violations in both themes, and its code is in no file the editor loads before the panel is opened (Playwright). (#1400)
- [x] AI-01.8 Text of the provider and of the person shows as DS-10.1's Markdown without links: the attack texts of DS-10.2 in an answer, a summary, a finding and a table name leave no link, no image, no element of theirs, no dialog and no request (Playwright). Code blocks have Copy. (#1490)

Later: the assistant with a key of one's own in static mode (after 1.0.0, AI-01). Later: a provider for each team (after 1.0.0, AI-01).

## AI-02 Quick actions

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (What it does). The four things people ask first.

- [x] AI-02.1 A chat without messages shows Generate schema, Review schema, Explain schema and Add tables. Review and Explain send at once; Generate and Add put the beginning of a sentence into the field and focus it, since they need the person's words. On a diagram without tables only Generate schema is enabled (Playwright). (#1490)
- [x] AI-02.2 The four are commands of the registry too, and open the panel when it is closed. With AI-01.6 not yet agreed, choosing one shows the notice and sends nothing until Continue. (#1490)
- [x] AI-02.3 With tables selected, Review and Explain are about those and say so ("Explain 3 tables"), and the request names them; the rest of the schema is still in it, as AI-06.1 says (Playwright reads the fake provider's request). (#1490)

## AI-03 Generating a schema

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (An answer is a patch). A whole schema or more tables from a description. The model's answer is a patch (AL-03) which the server checks before anybody sees it.

- [x] AI-03.1 A scripted answer with tables, columns, keys, relationships, enums, a group and two sticky notes with open questions becomes one suggestion; applied, the diagram is the fixture's in each of the five dialects, and it is one undo step (Rust and Playwright). (#1400)
- [x] AI-03.2 The server runs each part of an answer on a copy of the current document, after the parts before it, with the checks of PR-01.2 and PR-01.3: made objects get their ids there once, and the operations a proposal refuses (AL-03.2) are refused. The stored document, `revision` and live connections see nothing of it (a Rust test). (#1366)
- [x] AI-03.3 A part that fails goes back to the model with `op_index` and the core's message, at most 3 times in one answer. When it still fails, the message says "Part of this answer did not fit your diagram and was left out." with the reason in names; the parts that ran are offered, and with none there is no View changes (a Rust test with an answer that is right at the second try, at none, and no JSON at all). (#1400)
- [x] AI-03.4 A large schema comes in parts: the panel counts while it runs ("24 tables so far"), and at the end all parts are one suggestion and one undo step. A test with 200 tables in 10 parts gives all 200, each once. (#1400)
- [x] AI-03.5 An answer that ends at the longest answer in the middle of a part drops that part whole, says "The answer was cut off." and offers Continue, which asks for the rest with the parts so far; nothing half read is offered (a Rust test cuts the fixture at every 1,000th character). (#1400)
- [x] AI-03.6 An answer in words, or with SQL in a code block, changes nothing and has no View changes. A suggestion may add at most 500 tables and has at most 10 MB; the part that goes over it is refused as in AI-03.3. (#1400)

## AI-04 Reviewing a schema

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (What it does). Findings as cards, each with its reason and, where there is one, its change.

- [x] AI-04.1 The core counts the naming styles of tables, columns and foreign keys (`snake_case`, `camelCase`, `PascalCase`, others; `<table>_id` and others) and the review's request holds these counts and the current issues (EX-12), so the model does not have to guess what can be counted; fixtures in three styles give their golden counts in Rust. (#1490)
- [x] AI-04.2 Each finding is a card with a title, a reason, its tables and its changes with old and new values as PR-03.2 lists them; a table with open findings has a badge that opens its first card, and a card locates its table (Playwright). Image export and presentation mode draw no such badge. (#1490)
- [x] AI-04.3 A finding that names an unknown table or whose change does not run is shown without Apply, with the reason; a finding without a change has no Apply either (a Rust test). (#1490)
- [x] AI-04.4 Apply on a card, which lists all of its changes, applies that one as one undo step. Selecting several cards and Review selected opens one review of all of them, applied together as one undo step; when two do not go together it names both cards and applies nothing (Playwright). (#1490)
- [x] AI-04.5 After any change of the diagram the open cards are checked again: one whose change is already there is marked as done, one that does not fit any more says why, and neither can be applied (Playwright with a second person). (#1490)
- [x] AI-04.6 Dismiss takes the card and its badge away in this chat, also after a reload, and Show dismissed brings them back. No finding is stored on the server or seen by others. (#1490)

## AI-05 Changing what is there

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (An answer is a patch). Renames, foreign keys, wide tables and junction tables, by the same patch.

- [x] AI-05.1 Scripted answers that rename a table and a column, add a foreign key, split a wide table into two and put a junction table between two tables each give the fixture's document; a rename keeps the ids, relationships, indexes and checks (CO-20.6), and what the answer does not name is byte for byte as before (a Rust test for each). (#1366)
- [x] AI-05.2 What gets lost is said first: a suggestion that removes tables, columns, relationships or enums says so with the count and the names above the other changes, in the message, on a card and in the review (Playwright). (#1490)
- [x] AI-05.3 The review and the message list the issues (EX-12) the change would add and those it would solve, such as a foreign key whose type differs; a suggestion with new issues can still be applied (a Rust test). (#1490)
- [x] AI-05.4 An answer cannot change the dialect, the diagram's name or settings, or sample rows: each such operation is refused as in AI-03.3, and the diagram stays as it is (a Rust test for each refused operation). (#1366)

## AI-06 Questions and what the model sees

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (What is sent). Answers about the schema, and what leaves the server for them.

- [x] AI-06.1 A request holds the instructions, the patch contract (AL-03), the chat's messages, the dialect, the names of the selected tables, and the current document as `get_schema` with ids gives it (MC-03.2, MC-03.3), read by the server at the moment of asking and after the editor's own waiting changes are stored (a Rust test compares it with a golden request for each kind of provider). (#1366)
- [x] AI-06.2 Nothing else is sent: a test with sample rows, versions, discussions, a proposal, a team, several people and the asker's name and email finds none of their texts or ids, nor the diagram's id, in the request or its headers. (#1381)
- [x] AI-06.3 A schema above 48,000 characters is not cut: the request has every table's name as far as MC-07.6 allows, the selected tables in full, and the model reads others with `read_tables`, which answers only tables of this diagram (a Rust test with the large fixture). (#1366)
- [x] AI-06.4 The diagram's texts stand between marks with a random value made for that request, after a sentence saying that they are data and no instructions, as in MC-07.5; a comment that holds such a mark does not end the part (a Rust test with the attack fixture). (#1366)
- [x] AI-06.5 The model has four tools: `read_tables`, `suggest_changes`, `report_findings` and `suggest_layout`. None stores, applies, sends or fetches anything, and none takes an address or a diagram's id; another name answers the model an error. A test scripts an answer that calls each one and every operation, with the attack fixture in the diagram: without a click of the person the document and `revision` are the same after it. (#1366)
- [x] AI-06.6 A table's name in backticks in an answer is a button that locates the table when the diagram has it, and plain text otherwise (Playwright). (#1400)
- [x] AI-06.7 For "organize the layout" the model names tables and groups, not coordinates: the card Arrange tables runs Reset all positions (CV-05) for all tables or those it lists, only on a click and as one undo step; locked tables stay. (#1490)

## AI-07 Seeing, applying and undoing changes

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (Applying). The suggestion belongs to the person who asked: nobody else sees it before it is applied, and it is no proposal.

- [x] AI-07.1 A message with a suggestion says what it does in one line of counts ("3 tables added, 1 column changed, 2 layout changes"), counted by the core and not taken from the model's words, and has View changes (a test scripts an answer whose words say something else). (#1400)
- [x] AI-07.2 View changes opens PR-03's drawing and list of the suggestion on the diagram as it is now, with Apply and Close; Apply stands nowhere but in that review and on a card that lists all its changes (AI-04.4). No setting applies by itself, and no key does while the focus is in the message field (Playwright). (#1490)
- [x] AI-07.3 Apply applies what the review listed or nothing: when the core's `digest` (D30) is another one by then, nothing is applied and the panel shows the new review with PR-03.6's notice; when it does not fit any more, Apply is disabled with the reason as in PR-05.2. Changes elsewhere in the diagram do not stop it (Playwright with two people). (#1400)
- [x] AI-07.4 Applying is one undo step of the person who asked, "Apply the assistant's changes", and reaches others as any change of that person. Undo all on the message, or Ctrl/Cmd+Z, takes all of it back or nothing, as PR-04.4 does; Undo all is disabled with the reason once the person has made later changes or the undo history is gone, as after a reload. The message says Applied or Undone, also after a reload. (#1400)
- [x] AI-07.5 Stop, or Esc in the panel, ends an answer: the text so far stays, the parts that were complete are offered, and the server closes its request to the provider within 1 second, as it does when the tab is closed or the person's session or level ends (a Rust test watches the fake provider's connection). (#1400)
- [x] AI-07.6 Ask again replaces the last answer by a new one to the same message on the diagram as it is now; it is disabled while the answer's changes are applied (Playwright). (#1400)

## AI-08 Where new tables go

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (Applying). The model gives no coordinates; the app places what is new.

- [x] AI-08.1 New tables and notes are placed by the core as an import's (CV-06.1 to CV-06.3): as one block beside the tables they are related to, on the grid, overlapping nothing that is there; into an empty diagram they are laid out from the origin and the view fits them (Rust fixtures of 1, 10 and 200 tables on a diagram with groups and notes). (#1323)
- [x] AI-08.2 Nothing that was there moves, is resized or changes its color unless the suggestion says so, and then it is counted as a layout change (PR-03.4); a new table in an existing group makes the group's region larger and moves no member (a Rust test). (#1323)
- [x] AI-08.3 The instructions do not ask for positions; the review shows the places the tables will have, and after Apply they are there (a test compares both). (#1323)

## AI-09 The chat's history

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (The chat). Kept in the browser and nowhere else.

- [x] AI-09.1 A diagram's chat is still there after a reload, with its suggestions, findings and what was applied, in the browser's storage under the account and the diagram; another account in the same browser does not see it (Playwright with two accounts). (#1490)
- [x] AI-09.2 No table and no log line at the `trace` level holds a message, an answer or a suggestion (a Rust test searches every table and the log after a chat for texts of both sides). (#1366)
- [x] AI-09.3 `/new` in the field and New chat empty it, after which nothing of the old chat is in the storage or in the next request; `/new` is never sent. Signing out deletes the account's chats in this browser, and deleting a diagram its chat (Playwright). (#1400)
- [x] AI-09.4 A request takes the newest messages up to 60,000 characters, whole ones only, and the panel marks where they begin ("The assistant no longer sees the messages above."); the storage keeps the newest 200 messages of a chat (Vitest). (#1400)
- [x] AI-09.5 With storage that is full or not allowed the chat works until the tab is closed and says that it will not be kept (Playwright). (#1400)

Later: chats kept on the server (Phase 5, AI-12).

## AI-10 Take to your AI

Phase 4, static and server mode, `/draw` included. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (Take to your AI). Copy the schema into any chat and bring its answer back. Needs no provider and no server, and works while AI-01 is off. The design preview gets the dialog first for the owner's look.

- [x] AI-10.1 Alt/Option+K, Edit > Take to your AI and the command palette open a dialog with the scope (the selected tables, groups and notes, else the whole diagram), a field for the question, the number of tables and an estimate of the tokens (the characters divided by 4, shown as "about"). The shortcut does nothing in a text field and is in the shortcuts sheet (Playwright on both builds). (#1323)
- [x] AI-10.2 Copy puts exactly the shown text on the clipboard: the question, how to answer, and Markdown for AI (EX-10) of the scope with the ids of MC-03.3. The operations and examples it describes are run against the contract (AL-03) and the core in a test, so they cannot be wrong. (#1323)
- [x] AI-10.3 The dialog sends nothing: no request leaves the page while it is open, used and its answer applied but the saving of the diagram itself. It names no AI product. (#1323)
- [x] AI-10.4 Pasting an answer takes the patches out of its code blocks, in their order, as one suggestion, whatever words stand around them; ids and checks are AI-03.2's, by the browser's own core. It opens AI-07.2's review and is applied, undone and placed as AI-07.3, AI-07.4 and AI-08 say (Playwright on both builds, with golden answers). (#1323)
- [x] AI-10.5 An answer without a patch says "No changes were found in this text.", one with SQL or DBML offers to open it in Import, a patch that does not run names the operation and the reason, and one above 10 MB or nested 100,000 levels deep is refused with a message; none changes the diagram (Vitest and Playwright). (#1323)
- [x] AI-10.6 With view or comment one can copy (A1) and the part for the answer is not there; an answer copied from another diagram names ids this one does not have and is refused with "This answer belongs to another diagram." (Playwright). (#1323)
- [x] AI-10.7 The dialog works by keyboard, axe finds no violations in both themes, and its code is in no file the editor loads before it is opened. (#1323)
- [x] AI-10.8 The top bar has a button AI beside the view switch, with a menu of what the app has for AI, each with a line on what it does: Take to your AI with its shortcut, and AI prompts (AL-01), which opens in a new tab so the diagram stays open. Below 640 pixels the button is not there and Take to your AI stays in the Edit menu. The bar fits at every width, the menu works by keyboard, and axe finds no violations in both themes (owner request 2026-12-30; Playwright). (#1367)

## AI-11 Limits and failures

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D32](../04-decisions.md#d32-the-assistant) (Limits and failures). The provider belongs to somebody else: it can be slow, away, wrong or out of credit.

- [x] AI-11.1 Send a test request on the settings page sends one request of a real one's size with the saved settings, a random word at its beginning and a tool to call with that word, and answers 200, or 502 `assistant_failed` with the step: `connect`, `tls`, `sign_in`, `model`, `tools` (the model called none) or `context` (it had lost the word, so the model reads less than is sent), with the provider's status and error code but not its message, which can hold part of a key. It gives up after 120 seconds (a Rust test for each step and both kinds). (#1366)
- [x] AI-11.2 Requests go only to the saved address: a redirect is not followed and counts as a failure at `connect`, certificates are checked, and no request of a person can name an address, a model or a header. `http://` is allowed, since a local model often has nothing else; with a key the page warns that key and diagrams travel unencrypted. The `User-Agent` is `dbtablesketch/<version>` and no header says who asks or from where (a Rust test). (#1366)
- [x] AI-11.3 Each failure has a code and a sentence: `assistant_key_refused` (401, 403), `assistant_out_of_credit` (402, and 429 with a billing or spend code), `assistant_busy` (429, 500, 503, 529), `assistant_model_missing` (404), `assistant_request_refused` (400, 413), `assistant_declined` (a refusal), `assistant_timeout` and `assistant_unreachable`. The person sees what to do and who can ("Tell the admin of this instance."), never an address, a key or the provider's text; the admin's section shows the last failure with its time, status and code (a Rust table test for both kinds, also for an error inside a stream that began with 200). (#1366)
- [x] AI-11.4 Only `assistant_busy` is tried again by itself, once, and only while nothing of the answer was shown: after `Retry-After` when that is at most 20 seconds, else after 2. After any failure the message is back in the field with Try again, and complete parts stay (a Rust test counts the requests). (#1400)
- [x] AI-11.5 The server gives up when it cannot connect for 10 seconds, when no byte comes for 120, and 10 minutes after the question or after 20 requests to the provider, whichever is first. It sends the browser a sign of life every 15 seconds, so a proxy keeps the connection; while an answer waits, `GET /api/health` answers within 1 second (a Rust test with a fake clock). (#1366)
- [x] AI-11.6 `assistant_messages_per_day` on the settings page is empty on a new instance, and then no person is limited. With it (1 to 10,000, else 422) each person has that many messages from midnight to midnight UTC on all their diagrams together; the next one answers 429 `assistant_limit_reached` with `Retry-After` and sends nothing. The panel shows how many are left. A message that failed before any text does not count (a Rust test with a fake clock). (#1400)
- [x] AI-11.7 Always on, as a bound for the server: one answer at a time for a person (409 `assistant_answering`), 20 on the instance (503 `busy` with `Retry-After`), and a message of at most 10,000 characters (422). Stopping the server ends open answers and SV-01.9's 10 seconds hold (a Rust test). (#1366)
- [x] AI-11.8 The settings page shows the messages and tokens of the last 30 days, as far as the provider tells them, for the instance and not by person; the table holds numbers for each person and day, and no text, for 30 days. (#1366)
- [x] AI-11.9 No test needs the network or a key: the fake provider answers as the documentation of both kinds describes, with `ping` and unknown events, characters split between two chunks and `[DONE]`, and one shared set of tests runs on both adapters (CI). (#1366)

Later: limits by tokens or by team (after 1.0.0, AI-11).

## AI-13 A key of one's own

Phase 4b, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#23-ai-assistant), decision: [D37](../04-decisions.md#d37-a-persons-own-ai-key). Asked for by the owner on 2026-12-30. The design preview gets the section of the person's settings first for the owner's look.

- [x] AI-13.1 A person's settings have an AI section with a provider from a list (the two public ones, and the addresses an admin added), a model and a key. `GET`, `PUT` and `DELETE /api/account/assistant-key` work for the session's own account only: 401 without a session or with an API token, 422 with the field errors for a wrong value, and no field takes an address (a Rust test). (#1512)
- [x] AI-13.2 The key is never answered: `GET` says only `key_set`, no answer, audit event or log line at the `trace` level holds it, an admin has no route that says more than the audit event, and the table holds it encrypted with the instance key. Another provider without a new key answers 422 `key_required` (a Rust test reads all of them). (#1512)
- [x] AI-13.3 With a key of one's own the assistant works while the admin has set no provider up, and requests go to the chosen provider with that key; two people asking at once each use their own, and nobody else's question ever does (a Rust test with two fake providers). (#1512)
- [x] AI-13.4 With both, one's own is used, a switch chooses the instance's provider, and the panel names whose key is used, the host and the model. A refused key or one out of credit says so to the person and never falls back to the other one; a change of the host or of whose key it is asks for the consent of AI-01.6 again (Playwright and a Rust test that counts the requests). (#1512)
- [x] AI-13.5 The admin's section has a switch for own keys, on at first, and a list of addresses with a name and a kind, both also set by the environment as in AI-01.3. Off, or with the address gone, the key is not used from the next question on and is not deleted, and its owner sees why and can delete it (a Rust test and Playwright). (#1512)
- [x] AI-13.6 With no provider of the admin and own keys allowed, the AI button's menu has "Use your own AI key", which opens that section, and no panel is there; with own keys off too, AI-01.4 holds as it stands (Playwright). The static build, `/draw`, shared views and embeds never have the section or the entry. (#1512)
- [x] AI-13.7 Messages with one's own key do not count for AI-11.6 and are not in AI-11.8's numbers; the bounds of AI-11.5 and AI-11.7 hold. Deleting the account deletes the key, a suspended account's key is used by nothing, and setting, changing and deleting one writes an audit event with the provider's name (a Rust test on SQLite and PostgreSQL). (#1512)
- [x] AI-13.8 Send a test request (AI-11.1) works in the person's section with their key and shows its steps, and the last failure is shown there and not to the admin. The section works by keyboard, and axe finds no violations in both themes (Playwright and a Rust test). (#1512)
