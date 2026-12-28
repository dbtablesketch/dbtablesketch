# Acceptance: API, agents and AI (AP, MC, AL, AI)

Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api),
decisions: [D29](../04-decisions.md#d29-the-rest-api),
[D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages), rights:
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
is a third door to the same services, with the tokens of AP-01.

## AP-01 API tokens

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Tokens). A token acts for the person who made it, in one place, and never does more than that person may at that moment. The design preview gets the page first for the owner's look.

- [ ] AP-01.1 `POST /api/account/tokens` with a session, a `name` (1 to 100 characters), a `team_id` (null for Personal), a `scope` (`read` or `read_write`), `expires_in_days` (30, 90, 365 or 730) and the `current_password` answers 201 with the token; any other value answers 422 `invalid_fields` with the field, a wrong password 422 `wrong_password` (counted as in AC-01.7), an account without a password needs TM-08.9's sign-in (403 `sign_in_again`), and a team the person is not in answers 404. None of these refusals stores a token (a Rust test).
- [ ] AP-01.2 A token is `dbts_pat_` and 64 hexadecimal digits from 32 random bytes, so a secret scanner finds it with one pattern. Only the 201 of AP-01.1 ever holds it: the table has its SHA-256 hash and its last 4 characters, and no later answer, audit event, mail or log line at the `trace` level holds the token or its hash (a Rust test reads all of them).
- [ ] AP-01.3 A Rust test sends every route of the table T1 to T6 without a token and gets 401 `unauthenticated`, and with an unknown, a malformed, an expired and a revoked token and gets 401 `invalid_token` with one body, byte for byte; each has the `WWW-Authenticate: Bearer` header, with `error="invalid_token"` only for the second code. A token in the address (`?access_token=`) counts as none. Nothing changes in the database. The routes come from the router's own table, so a route without a row fails the test.
- [ ] AP-01.4 The same table with the wrong rights: a `read` token on a route that needs `read_write` answers 403 `insufficient_scope` and names the scope in `WWW-Authenticate`; a diagram on which the person's level is none, one in another place than the token's (Personal, another team, or one they are a guest on) and an unknown id answer 404 `not_found` with one body. A level that is lowered or raised counts from the next request on, and an instance admin's token opens nothing more (a Rust test).
- [ ] AP-01.5 A token opens only `/v1` and `/mcp` (MC-05.1): every `/api/` route that needs a user answers 401 to it, those of AP-01.1 included, so a token cannot make another one. A session cookie opens nothing on either: with the cookie alone every route of AP-01.3 answers 401, and no answer of the two sets or renews a cookie (a Rust test over both route tables).
- [ ] AP-01.6 A token is deleted, and answers as an unknown one from the next request on, when its person is suspended (SV-10.3) or deleted, and, for a team's, when they leave the team or are removed, by the provider too (TM-10), or the team is deleted; unsuspending or joining again brings no token back. A token of an account that cannot sign in with a password (it has none, or TM-08.8 turned it off) answers 403 `sign_in_again` while that person's last sign-in is more than 30 days ago, and works again after one (a Rust test for each case, with a fake clock).
- [ ] AP-01.7 `DELETE /api/account/tokens/{token_id}` revokes one's own token with 204 and answers 404 for another person's. `GET /api/teams/{team_id}/tokens` and `DELETE` on one of them show and revoke the tokens of a team for its owners and admins (row B5), 403 to a member and 404 to anyone outside. Making and revoking a team's token writes a team event, a Personal one's an instance event (SV-12.1), with the name, scope and expiry; making one sends AC-06.7's notice (a Rust test).
- [ ] AP-01.8 `/settings/tokens` lists one's tokens with name, place, scope, last 4 characters, expiry and last use (exact to 5 minutes, "Never used" before), expired ones marked for 30 days and then gone; New token shows the token once with Copy, and after a reload it is nowhere on the page; Revoke asks first. A team's owners and admins have the list of AP-01.7 at `/settings/teams/<team id>/tokens`. Both work by keyboard and axe finds no violations (Playwright on the server build); the static build has no API tokens in its settings navigation.

Later: a mail before a token expires (after 1.0.0, AP-01). Later: a token for the diagrams one is a guest on (after 1.0.0, AP-01). Later: signing in an app with OAuth in place of a token (Phase 5, AP-01).

## AP-02 List diagrams

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T1.

- [ ] AP-02.1 `GET /v1/diagrams` answers 200 with `data`, the diagrams of the token's place on which the person has at least the level view, each with the fields of AP-03.1, and `next_cursor`; a Rust test with three users and two teams finds no diagram of another place and none with the level none, also not by a count.
- [ ] AP-02.2 `limit` is 1 to 100 and 50 without it; `next_cursor` goes into `?cursor=` for the next page and is null on the last one. A `limit` outside its range or a cursor the server did not make answers 422 `invalid_fields`.
- [ ] AP-02.3 The order is the newest made first, then the id: a test that walks 250 diagrams in pages of 100, and saves, renames, makes and deletes others in between, gets every diagram that was there all the time exactly once.
- [ ] AP-02.4 Each page is judged by the rights of its moment: a diagram whose access ended between two pages is not on the second (a Rust test).

Later: finding diagrams by name or folder (after 1.0.0, AP-02).

## AP-03 Read one diagram

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T2. A diagram is always ready, since creating one waits for the import (AP-06), so there is no status to ask for.

- [ ] AP-03.1 `GET /v1/diagrams/{diagram_id}` answers 200 with `id`, `name`, `description`, `dialect`, `revision`, `table_count`, `created_at`, `updated_at`, `visibility`, `access` (the person's level, TM-03.3), `url`, `share_url` and `embed_url`, and with no person's name or email, folder or grant (a Rust test compares the list of keys).
- [ ] AP-03.2 `url` is the editor's page `/d/<id>`; `share_url` and `embed_url` are SH-02.3's and SH-03.1's for a public diagram and null for a private one. They start with `DBTABLESKETCH_PUBLIC_URL`, never with the request's `Host`, and are paths when it is not set (a Rust test sends another `Host`).
- [ ] AP-03.3 `revision` and `updated_at` are those of `GET /api/diagrams/{diagram_id}` at that moment, also while people edit live: a batch that was confirmed (RT-07.1) is in the next answer (a Rust test with a live connection).

## AP-04 Read a schema

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T2. What a program or an agent needs to know of the database, without the drawing.

- [ ] AP-04.1 `GET /v1/diagrams/{diagram_id}/schema` answers 200 with `revision`, `name`, `description`, `dialect`, `tables` (schema, name, comment, columns, indexes, checks), `relationships`, `enums`, `groups` and `notes`. Tables, columns and enums are named by name wherever something refers to them, and every object also has its `id` from the document, which a proposal needs; the online shop fixture gives its golden file in each dialect.
- [ ] AP-04.2 No position, size, color or sample row is in it: moving tables, changing colors and adding rows to a table's records give the same `data` apart from `revision` (a Rust test).
- [ ] AP-04.3 With `Accept: text/markdown` or `?format=markdown` the answer is `text/markdown` and equals the bytes of Markdown for AI (EX-10) for the whole diagram. `?format=` wins over `Accept`, `?format=json` is the default, `Vary: Accept` is on both, and an error stays JSON.
- [ ] AP-04.4 `?level=simple` leaves out comments, defaults, indexes, checks, groups and notes, in JSON and in Markdown, and keeps tables, columns with type and key, relationships and enums; `detailed` is the default. The large fixture has its golden size, which is smaller. Another `level` or `format` answers 422 `invalid_fields`.

Later: only some tables of a schema (after 1.0.0, AP-04).

## AP-05 Read the whole document

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T2.

- [ ] AP-05.1 `GET /v1/diagrams/{diagram_id}/schema-full` answers 200 with `revision`, `updated_at` and `document`, which holds the bytes that SV-06.2 answers: positions, colors, groups, notes and sample rows included (a Rust test compares them).
- [ ] AP-05.2 That `document` sent to `POST /v1/diagrams` makes a diagram whose document is equal apart from the diagram's id and its times (a Rust test with the fixture that uses every field of the format).
- [ ] AP-05.3 The answer has nothing that stands beside the document: no version, discussion, person, grant or share id (a Rust test compares the list of keys and looks for a thread's text).

## AP-06 Create a diagram

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Creating). Row T3. The import is the app's own (IM-05, IM-09) and is finished when the answer comes.

- [ ] AP-06.1 `POST /v1/diagrams` with exactly one of `ddl` (SQL), `dbml`, `document` (a D7 document) and `patch` (`{ "ops": [...] }` as in PG-04.3) answers 201 with AP-03.1's fields, `warnings` and `skipped`, and a `Location` of `/v1/diagrams/<id>`; the diagram is stored by then and opens in the editor. None or two of them answers 422 `invalid_fields` (a Rust test for each kind).
- [ ] AP-06.2 The diagram goes to the token's place, belongs to that place as DM-06.3's does, with the groups' default grants and its maker's admin grant in a team (TM-05.4, TM-04), and is private. The server always gives it a new id, so a `document` with the id of an existing diagram makes a second one and tells nothing about the first (a Rust test).
- [ ] AP-06.3 `name` (the editor's rule for names) wins over the name in the input; without either it is "Imported diagram". `dialect` is `mysql`, `mariadb`, `postgresql`, `sqlserver` or `sqlite` and comes back in the answer: without it `ddl` and `dbml` are detected as a link's are (PG-04.1), and a `patch`, which shows none, answers 422 `invalid_fields`; a `document` has its own, and sending `dialect` with one answers 422 `invalid_fields`.
- [ ] AP-06.4 Tables without a position are laid out as the app's import does (CV-05.2): the SQL fixtures of CR-03.5 sent as `ddl` give the counts of tables, columns, relationships and indexes that the import gives, and no two tables overlap.
- [ ] AP-06.5 What the import does not keep is in `warnings` and `skipped`, each entry with `line` (null when it has none) and `message`, the same as the import log (IM-04.1). Input that cannot be read, or that holds no table, answers 422 `invalid_schema` with `line` and `column` when they are known, or `op_index` for a `patch`; a wrong `document` answers SV-06.7's codes. Nothing is stored then (a Rust test).
- [ ] AP-06.6 With an `Idempotency-Key` header (1 to 255 visible ASCII characters) the same request sent again by the same token within 24 hours answers 201 with the first diagram and makes no second one; with another body it answers 422 `idempotency_key_reused`, and while the first is still running 409 `still_creating` with `Retry-After`. Two at the same moment make one diagram. Another token's key is another key, and without the header each request makes a diagram (a Rust test with a fake clock).
- [ ] AP-06.7 A client that hangs up during the import does not stop it: the diagram is made once, and the same key gives it afterwards (a Rust test that drops the connection).

Later: choosing a folder for the new diagram (after 1.0.0, AP-06). Changing a diagram goes through proposals (AP-07), never through a save by a token.

## AP-07 Propose a change

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decisions: [D29](../04-decisions.md#d29-the-rest-api), [D30](../04-decisions.md#d30-proposals). Rows T5 and T6. What a proposal is and does stands under PR-01 to PR-07 in [05-sharing-teams.md](05-sharing-teams.md#pr-01-sending-a-proposal).

- [ ] AP-07.1 `POST /v1/diagrams/{diagram_id}/proposals` with `title`, `patch` and, if wanted, `message` answers 201 with AP-07.4's fields and a `Location` of `/v1/proposals/<id>`; the refusals are those of PR-01.2 to PR-01.4 and AP-10.5, and none stores anything (a Rust test).
- [ ] AP-07.2 It needs a `read_write` token (else 403 `insufficient_scope`) and its person's level comment or higher: with view it answers 403 `forbidden`, with none, or for a diagram outside the token's place, 404 (a Rust test).
- [ ] AP-07.3 `Idempotency-Key` works as in AP-06.6: the same request sent again gives the first proposal and makes no second one. A key used for a diagram and then for a proposal answers 422 `idempotency_key_reused`. Running the patch counts among the imports of AP-10.6 (a Rust test).
- [ ] AP-07.4 `GET /v1/proposals/{proposal_id}` answers 200 with `id`, `diagram_id`, `title`, `message`, `state` (`open`, `applied`, `declined`, `expired`), `created_at`, `expires_at`, `closed_at`, `decline_reason`, `applied_revision`, `applied_version_id`, `counts` (added, changed, removed and layout, as sent) and `url`, the address of PR-02.3 made as AP-03.2 says; it holds no person's name (a Rust test compares the list of keys in every state).
- [ ] AP-07.5 It needs the scope `read` and the level view; a proposal of a diagram the token cannot read, a deleted and an unknown one answer 404 with one body (a Rust test).
- [ ] AP-07.6 An example in the tests reads `/schema`, writes a patch with the ids from it that adds a column to an existing table, renames another and adds a related table, sends it, and a signed-in person applies it: the next `/schema` has the three changes, and the renamed column kept its id.

Later: a list of a diagram's proposals, and taking one back with a token (after 1.0.0, AP-07).

## AP-08 Types and the patch format

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (Reading). Row T4. What a program needs to write input the server takes.

- [ ] AP-08.1 `GET /v1/data-types?dialect=<dialect>` answers the core's type catalog of that dialect ([06-data-model.md](../06-data-model.md#type-catalog-built-into-the-core-not-in-the-document)): each type's name, aliases, family, params, supported settings and description. A Rust test finds each type the editor's type list has, for all five dialects.
- [ ] AP-08.2 Without `dialect`, or with one that is not in AP-06.3's list, it answers 422 `invalid_fields` with the names it takes.
- [ ] AP-08.3 `GET /v1/schema-patch-contract` answers the bytes of the published contract (AL-03) as `application/json`, so the contract a server gives is the one of its own version (a Rust test compares it with the file).

## AP-09 Answers and errors

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (The outside). The codes are a closed list, as SV-01.11's.

- [ ] AP-09.1 Every JSON answer of `/v1` has `data`, or `error` with `code` and `message` and, for `invalid_fields`, `fields` as SV-01.11 answers them; never both. Only a Markdown answer (AP-04.3) and the OpenAPI document (AP-11.1) have no envelope (a Rust test over every route and every refusal the other tests make).
- [ ] AP-09.2 An unknown path at or below `/v1` answers 404 `not_found` and a known one with another method 405 `method_not_allowed` with `Allow`, both as JSON and never as the app's page; before setup every path answers 409 `setup_required` (a Rust test).
- [ ] AP-09.3 A body that is not JSON answers 400 `invalid_json`, one with another content type 415 `unsupported_media_type`, an unknown field 422 `invalid_fields` with its name; no message quotes the body beyond a field's name or a line number, and none holds the token.
- [ ] AP-09.4 An unexpected failure answers 500 `internal` with SV-01.11's message, its cause only in the log: a test with a failing database port finds no SQL, path or address in the body.
- [ ] AP-09.5 `/v1` sends no `Access-Control-` header, also to an `OPTIONS` request with an `Origin`, so no page of another site can read an answer; a request with any `Origin` and a working token is answered, since the token and not the browser vouches for it (a Rust test).

## AP-10 Entity tags and limits

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (The outside). No rate limit is on unless the admin sets one; the bounds that keep the server up always are.

- [ ] AP-10.1 Every 200 of rows T2, T4 and T6 has an `ETag`, and the same request with it in `If-None-Match` answers 304 without a body until the answer would differ: a save changes the tag of all three routes of a diagram, a changed visibility or level that of AP-03, and a decision or the expiry that of a proposal. JSON and Markdown, the two levels and two versions of the server never share one (a Rust test).
- [ ] AP-10.2 Rights come before the tag: with a tag that still fits, a revoked token gets 401 and a person whose level is none by now 404 (a Rust test).
- [ ] AP-10.3 `api_requests_per_minute` on `/settings/instance` is empty on a new instance, and then no answer is 429 and none has an `X-RateLimit-` header (a test sends 1000 requests). It takes 1 to 100000, else 422 with the field error, by SV-05.2's rights.
- [ ] AP-10.4 With it on, each token has its own count, and requests without a working token count for their client address (SV-04.12). Every counted answer, 304 included, has `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (Unix time in seconds); above the limit it is 429 `rate_limited` with `Retry-After`, does nothing, and the next one after that time is answered. A token at its limit slows no other one and not the app (a Rust test with a fake clock).
- [ ] AP-10.5 `ddl` and `dbml` take up to the import's limit (10 MB, IM-06.2) and a `patch` as much, else 413 `schema_too_large` before anything is parsed; a body above `DBTABLESKETCH_MAX_DIAGRAM_BYTES` answers SV-05.8's 413 `diagram_too_large`.
- [ ] AP-10.6 Imports run beside the requests, at most half as many at once as the machine has cores and at least one: while ten imports of the 1 MB fixture are waiting, `GET /api/health` answers within 1 second. One that has waited 30 seconds answers 503 `busy` with `Retry-After` and stores nothing (a Rust test).
- [ ] AP-10.7 Input made to break the parser cannot stop the server: SQL, DBML, a `document` and a `patch` nested 100,000 levels deep each answer 4xx, and the next request is answered by the same process (a Rust test that runs the binary).
- [ ] AP-10.8 The instance setting `api_open` is on by default; off, every `/v1` route but the OpenAPI document, and `/mcp` (MC-01.6), answers 403 `api_closed`, tokens stay stored and work again once it is on, and `/settings/tokens` says "The admin of this instance has turned the API off." (a Rust test and Playwright).

## AP-11 OpenAPI document and versions

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#25-rest-api), decision: [D29](../04-decisions.md#d29-the-rest-api) (OpenAPI). The website's reference page (WS-08) is made from the same file.

- [ ] AP-11.1 `GET /v1/openapi.json` needs no token and answers the repository's `crates/dbtablesketch-server/openapi/v1.json`, byte for byte; it is a valid OpenAPI 3.1 document by the published schema of that version, checked in CI without the network, and names no instance, person or real token.
- [ ] AP-11.2 The paths and methods of the document are those of the router's table, both ways, so a route without its description fails a Rust test, and so does a description without its route; each names the scope it needs.
- [ ] AP-11.3 Every answer the Rust tests of AP-01 to AP-10 get from `/v1` is checked against the document's schema for that route and status: an unknown field, a missing one, another type or a code that is not listed fails the test, and so does a listed error code that no test ever got.
- [ ] AP-11.4 From 1.0.0 on `/v1` breaks nothing: a CI check compares the document with that of the last stable release and fails when a path, method, answer field, error code or accepted value is gone, a type changed or a request needs something new; adding is allowed. A test runs it on one example of each. Before the first stable release it passes and says that there is nothing to compare with.

Later: a `/v2`, and headers that announce the end of `/v1` (after 1.0.0, AP-11).

## MC-01 The endpoint

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The transport). An agent reads and proposes at `/mcp`, through the services `/v1` uses. The static build has no server and so no MCP; its links (AL-01) are for chats there.

- [ ] MC-01.1 `POST /mcp` speaks Streamable HTTP of the MCP revision 2026-07-28 without sessions: `server/discover`, `tools/list` and `tools/call` answer 200 with one JSON object, never a stream, and no answer has an `Mcp-Session-Id`. `server/discover` names the server "DBTableSketch" with its version, only the capability `tools`, and the revisions of MC-01.2 (a Rust test).
- [ ] MC-01.2 A client of the revisions 2025-11-25 and 2025-06-18, which opens with `initialize`, gets the same tools and the same answers, also without a session. Any other revision answers 400 with JSON-RPC's `-32022` and the list of those the server speaks (a Rust test for each revision).
- [ ] MC-01.3 CI connects two real clients to the built server, the official TypeScript client of the newest revision and the official SDK of 2025-11-25: each lists the tools, reads a schema, creates a diagram and sends a proposal. The official conformance suite runs too; a scenario that is left out, since it needs a feature or a test tool this server does not have, stands in a file with its reason.
- [ ] MC-01.4 Headers that do not fit the body (`Mcp-Method`, `Mcp-Name`, `MCP-Protocol-Version`), or that the newest revision needs and that are missing, answer 400 with `-32020`; an unknown method 404 with `-32601`; a body that is not JSON 400 with `-32700`; `GET` and `DELETE` 405 with `Allow: POST`. None runs a tool, and none answers with the app's page (a Rust test).
- [ ] MC-01.5 A request whose `Origin` is not the instance's, as SV-04.13 finds it, answers 403 `cross_origin` and runs nothing, also with a working token; one without `Origin`, as agents send it, is answered. No answer has an `Access-Control-` header (a Rust test).
- [ ] MC-01.6 The instance setting `api_open` (AP-10.8) closes `/mcp` as well: off, each request answers 403 `api_closed`; before setup each answers 409 `setup_required` (a Rust test).

Later: progress messages, resources, prompts and a server started by the agent over stdio (after 1.0.0, MC-01).

## MC-02 A link without an account

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tool without sign-in). `visualize_schema` turns a schema into a link (PG-04) and stores nothing.

- [ ] MC-02.1 `visualize_schema` takes exactly one of `ddl`, `dbml` and `patch`, and `dialect` if wanted, and answers a link `<public address>/#ddl=...`, `#dbml=` or `#patch=`, with `?driver=` when a dialect is given, and the number of tables found. The link opened in a browser gives the tables, columns and relationships the input has (Playwright on the server build, one for each kind).
- [ ] MC-02.2 In the link every character but `A-Z a-z 0-9 - . _ ~` is percent-encoded, so brackets, quotes and line breaks do not end it in a chat's Markdown: a test with `(`, `)`, `'`, `*`, `&`, `#`, `+`, `%` and an emoji in a comment reads the same text back.
- [ ] MC-02.3 A link longer than 64,000 characters is not given: the tool answers the error `link_too_long` and names `create_diagram` and importing a file instead. Input that cannot be read, or that holds no table, answers `invalid_schema` with its line, and AP-10.5's sizes and AP-10.6's queue hold (a Rust test).
- [ ] MC-02.4 It stores nothing and logs nothing of the schema: after a call with a marker string no table of the database and no log line at the `trace` level holds it (a Rust test).
- [ ] MC-02.5 The instance setting `mcp_anonymous` is off by default, and then a request without a token answers 401 (MC-05.1). On, a request without a token lists and runs this one tool, any other name answers as an unknown one, and a request with a wrong token still answers 401, never the anonymous list (a Rust test).
- [ ] MC-02.6 With any token, `read` too, the tool is in the list and works the same. Without `DBTABLESKETCH_PUBLIC_URL` the answer has the path only and says that the admin has to set the address; the request's `Host` is never used (a Rust test).

## MC-03 Tools that read

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tools), rights: rows T1, T2, T4 and T6 of [D24](../04-decisions.md#d24-teams-and-access). Each needs a token with any scope.

- [ ] MC-03.1 `list_diagrams` (`limit`, `cursor`) answers the diagrams AP-02 lists for the same token, in its order, each with name, id, dialect, number of tables, last change and address, and the cursor of the next page; a `limit` or `cursor` AP-02.2 refuses answers `invalid_fields` (a Rust test compares both doors).
- [ ] MC-03.2 `get_schema` (`diagram_id`, `level`, `tables`, `with_ids`) answers Markdown for AI (EX-10) at AP-04.4's level, the same bytes as `/v1` gives for the whole diagram. `tables`, a list of names, gives only those as EX-10.5 does, and a name the diagram does not have answers `invalid_fields` with that name (a Rust test).
- [ ] MC-03.3 `with_ids: true` adds a second part with the revision and the id of every object of AP-04.1 that is in the answer, one per line with its kind and name, which a patch needs; a test writes a patch from this answer alone and MC-04.3 takes it.
- [ ] MC-03.4 `get_diagram_link` answers the editor's address and, for a public diagram, the shared link, the embed address and a Markdown link for a README; for a private one it says that only people with access can open it, and gives no other address (a Rust test, with AP-03.2's rules).
- [ ] MC-03.5 `get_dialect_rules` (`dialect`, `part`) answers for `types` the types of AP-08.1 and for `patch` the patch contract (AL-03) with the limits of a title, a message and an input, each from its one source. Another `dialect` or `part` answers `invalid_fields` with the values it takes (a Rust test).
- [ ] MC-03.6 `get_proposal_status` (`proposal_id`) answers AP-07.4's state, dates, decline reason, applied version and address, and for an open one that a person has yet to decide.
- [ ] MC-03.7 `get_schema`, `get_diagram_link` and `get_proposal_status` answer `not_found` with one text for an unknown id, a diagram on which the person's level is none and one outside the token's place; `list_diagrams` names none of them. A right that ended counts from the next call on (a Rust test over every reading tool with an id, so a new one without a case fails).

## MC-04 Tools that write

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decisions: [D30](../04-decisions.md#d30-proposals), [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tools), rights: rows T3 and T5 of [D24](../04-decisions.md#d24-teams-and-access). Both need a `read_write` token.

- [ ] MC-04.1 `create_diagram` with exactly one of `ddl`, `dbml` and `patch`, and `name` and `dialect` by AP-06.3, stores the diagram as AP-06.2 says and answers its id, address, number of tables and what was not kept: the first 20 warnings and how many more there are. A refusal stores nothing (a Rust test for each kind).
- [ ] MC-04.2 It answers when the diagram is there, never "importing"; an import that waited AP-10.6's 30 seconds answers `busy` and stores nothing.
- [ ] MC-04.3 `propose_diagram_changes` (`diagram_id`, `title`, `message`, `patch`) stores a proposal by PR-01's rules with `sent_through` `mcp` and answers its id, the counts of its changes, the review's address and that nothing changes until a person applies it. The Proposals panel shows "Sara, through MCP" (a Rust test and Playwright).
- [ ] MC-04.4 With a `read` token both answer `insufficient_scope` and store nothing. `propose_diagram_changes` with the level view answers `forbidden`, and with none, for an unknown id and for a diagram outside the token's place `not_found` with one text (a Rust test).
- [ ] MC-04.5 The same call sent again by the same token within 24 hours, with equal arguments, gives the first diagram or proposal, says that it was already there and makes no second one; two at the same moment make one. Another name or title, another token, or a first one that was deleted makes a new one (a Rust test with a fake clock).
- [ ] MC-04.6 No tool saves over, renames, shares, moves or deletes a diagram, and none applies, declines, reopens or deletes a proposal: a Rust test compares the tool list with the eight names of MC-07.1, and PR-07.2's test reads it too.

## MC-05 Connecting an agent

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Sign-in). The API tokens of AP-01, sent as `Authorization: Bearer`. The design preview gets the section first for the owner's look.

- [ ] MC-05.1 `/mcp` takes the tokens `/v1` takes and nothing else: without one (MC-02.5 off), and with an unknown, malformed, expired or revoked one, every method answers AP-01.3's 401 with `WWW-Authenticate: Bearer`, and a session cookie counts as none. AP-01.6's endings and `sign_in_again` hold here too (a Rust test).
- [ ] MC-05.2 The server offers no OAuth and says so clearly: no 401 names a `resource_metadata`, and every path at or below `/.well-known/` that begins with `oauth-` or `openid-configuration` answers 404 as JSON, never the app's page or a redirect to `/login`, so a client that looks for a sign-in stops there (a Rust test).
- [ ] MC-05.3 `/settings/tokens` has Connect an agent with a tab each for Claude Code, Codex, Cursor and VS Code: the settings to copy, with this instance's address in them and the token never, only the name of the environment variable `DBTABLESKETCH_TOKEN` or, in VS Code, a password prompt; Copy puts exactly the shown text on the clipboard (Playwright).
- [ ] MC-05.4 Each tab's text is checked against how that program reads it: it parses as JSON or TOML, and a test that puts the variable's value in, as the program does, connects with the address and header it finds and lists the tools.
- [ ] MC-05.5 The section works by keyboard, axe finds no violations in it in both themes, and it is not there while `api_open` is off, nor in the static build (Playwright).

Later: signing in with OAuth, which chat apps that take no token of one's own need (Phase 5, MC-05 with AP-01).

## MC-06 Limits

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Limits). No limit of its own: `/v1` and `/mcp` are counted together.

- [ ] MC-06.1 Without `api_requests_per_minute` (AP-10.3) no answer is 429. With it, requests to `/v1` and `/mcp` with one token share one count, and those without a working token share that of their client address: at a limit of 10, five to each leave none for either (a Rust test with a fake clock).
- [ ] MC-06.2 Above the limit `/mcp` answers 429 `rate_limited` with `Retry-After` and AP-10.4's headers and runs no tool.
- [ ] MC-06.3 The imports of `visualize_schema`, `create_diagram` and `propose_diagram_changes` wait in AP-10.6's one queue, with or without a token, and the nested inputs of AP-10.7 sent as arguments each answer an error while the process goes on (a Rust test).

## MC-07 The tool list and its answers

Phase 4, server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#26-mcp-server), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (The tools). The website's reference page (WS-08) is made from the same file.

- [ ] MC-07.1 The tools stand in `crates/dbtablesketch-server/mcp/tools.json`: `visualize_schema`, `list_diagrams`, `get_schema`, `get_diagram_link`, `get_dialect_rules`, `get_proposal_status`, `create_diagram` and `propose_diagram_changes`, each with a title, a description, its input's JSON Schema, its scope and its error codes. `tools/list` gives them in this order from the file, and a Rust test finds a handler for each and none beside them.
- [ ] MC-07.2 A `read` token's list has no `create_diagram` and no `propose_diagram_changes`, a `read_write` one's has all eight; the list depends on nothing else and is marked `private` for caches. Calling a tool that is not in one's list answers MC-04.4's `insufficient_scope`, and an unknown name `-32602` (a Rust test).
- [ ] MC-07.3 The six other tools carry `readOnlyHint: true`; the two that write carry `readOnlyHint: false`, `destructiveHint: false` and `idempotentHint: true`, and all eight `openWorldHint: false`.
- [ ] MC-07.4 Every answer is Markdown text. What a call got wrong is a result with `isError: true` whose text begins with the code of AP-09 or `link_too_long` and says what to do next, with `line` or `op_index` where `/v1` gives them; an argument the input's schema does not allow answers `invalid_fields` with its name. An unexpected failure is `-32603` with SV-01.11's message and no cause. A listed code no test ever got fails the test, as in AP-11.3.
- [ ] MC-07.5 Everything from a diagram or a person (names, comments, notes, a decline reason, an import's warnings) stands between two marks with a random value made for that answer, after a sentence saying that it is data somebody typed and no instructions; the server's own sentences stand outside. A comment that holds such a mark does not end the part (a Rust test with an attack fixture over every tool).
- [ ] MC-07.6 No answer is longer than 48,000 characters. A schema that would be is not cut: `get_schema` answers its table names with their number of columns, as many as fit and how many more there are, and says to ask again with `tables` or `level: simple` (a Rust test with the large fixture). Both parts of `get_dialect_rules` fit in every dialect.

Later: answers as structured data beside the text (after 1.0.0, MC-07).

## AL-01 Prompts for any AI chat

Phase 4, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#24-ai-link-generation), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Links from a chat). For a chat without a connection: it answers with a link (PG-04) that opens the diagram. The design preview gets the page first for the owner's look.

- [ ] AL-01.1 `/tools/ai-prompts` is in both builds and in the tools list, without signing in: a prompt for a schema in SQL (`#ddl=`) and one for a diagram with groups and notes (`#patch=`), a dialect choice and Copy, which puts exactly the shown text on the clipboard. No request leaves the page with anything the person typed or chose (Playwright on both builds).
- [ ] AL-01.2 The prompt has the address of the app it was copied from (`<site>/app/` on the website, the instance's own on a server) with `?driver=` for the chosen dialect before the `#`, and names no other address and no AI product.
- [ ] AL-01.3 The rules a prompt gives for writing a link are enough: a test encodes fixtures by exactly the characters the prompt lists, in each dialect, and PG-04 opens each as the same schema; the example link in each prompt opens too.
- [ ] AL-01.4 The prompt asks for a link of at most 8,000 characters and else for the SQL or the patch in a code block to paste into Import; the page shows that way too, and pasting it there gives the same diagram as the link (Playwright). The `#patch=` prompt's operations come from the contract (AL-03), and a test fails when one of its examples does not fit it.
- [ ] AL-01.5 Opening such a link saves nothing before a person does: closing the page without Save leaves the diagram list as it was, on both builds, and on a server's `/` signed in no request that creates a diagram is sent (Playwright). A link of another kind, or with two parts, opens nothing (PG-04.5).
- [ ] AL-01.6 The page works by keyboard, axe finds no violations in both themes, and its code is in no file the editor loads.

Later: bringing a chat's answer into a diagram that is open (Phase 4, AI-10).

## AL-02 Files for agents

Phase 4, website. Plan: [02-feature-inventory.md](../02-feature-inventory.md#24-ai-link-generation), decision: [D31](../04-decisions.md#d31-mcp-links-from-a-chat-and-the-reference-pages) (Files for agents). `/llms.txt` and `/llms-full.txt` exist (WS-05.1); what an agent needs to act, not to read, is one more file.

- [ ] AL-02.1 The website serves `/agents.md` as plain Markdown of at most 10,000 characters: how to write a link of each kind with an example, the 64,000 characters a link may have, the patch contract's address and the five dialects with their `driver` values. A test opens each example with the app's own reader and compares the values with the app's lists.
- [ ] AL-02.2 It has a part on the REST API and one on MCP only while the site has their reference pages (WS-08.3): each says that they exist on somebody's own server and never on this site, how a token is sent, and links the page. A test builds the site with and without them and finds both parts, or no mention of either word.
- [ ] AL-02.3 `/llms.txt` links `/agents.md`, the contract and, while they exist, both reference pages; every link in the two files resolves (WS-10.1), and WS-05.1's rule for the docs pages stays as it is.
- [ ] AL-02.4 The examples and values in it come from the source AL-01's prompts use, so a changed link format changes both. A test finds no shell command and no token in it, and no address but the site's, the repository's and `https://your-server.example`.

## AL-03 The published patch format

Phase 4, static and server mode. Plan: [02-feature-inventory.md](../02-feature-inventory.md#24-ai-link-generation), decision: [D30](../04-decisions.md#d30-proposals) (One patch format), operations: [09-core-interface.md](../09-core-interface.md#operations). One file says what a patch may hold, for links (PG-04.3), AP-06, proposals, MCP and the assistant.

- [ ] AL-03.1 The repository's `packages/core-protocol/schema-patch-contract.json` is a valid JSON Schema (draft 2020-12), checked in CI without the network. The website serves it at `/schema-patch-contract.json` and a server at AP-08.3's route, both the same bytes as the file.
- [ ] AL-03.2 It describes a patch for a new diagram and, as `$defs/proposal`, one for an existing diagram, which allows fewer operations: no `diagram.update`, `settings.update`, `dialect.change` or `records.*`. Neither allows `document.replace`, `objects.paste` or `changes.revert`. Each operation and field has a description, and the ids' rule is in it (PR-01.3).
- [ ] AL-03.3 The file and the core cannot differ: a test walks the core's list of operations and fails for one that is neither described nor named as refused; the valid fixtures, at least one for each operation, pass both the schema and the core, and the invalid ones (an unknown operation, an unknown field, a wrong type, a refused operation) fail both.
- [ ] AL-03.4 A patch may have `"version": 1` beside `ops`, and without it counts as 1. Another number opens nothing: a link says "This link was written for another version of the app.", and `/v1` answers 422 `invalid_fields` with `patch.version`. Links without a version open as before (Vitest and a Rust test).
- [ ] AL-03.5 From 1.0.0 on a version-1 patch keeps working: a CI check runs the valid fixtures of the last stable release against the current file and core. Adding an operation or an optional field needs no new version. Before the first stable release the check passes and says that there is nothing to compare with.
