---
title: API tokens
searchTitle: API tokens to read and create diagrams
description: Let a program read the diagrams on your server and make new ones. Make a token, send a first request, and see what a program can and cannot do.
---

On a [self-hosted server](../getting-started.md#run-your-own-server), a program
can work with your diagrams through an API. It needs a token, and everyone with
an account can make one. An AI agent uses the same tokens: see [Connect an
agent](./connect-an-agent.md).

A program with a token can:

- list the diagrams of one place and read each of them;
- with **Read and write**, also make new diagrams there, and [propose changes](./proposals.md)
  to those that are there, which a person applies or declines.

It can never change a diagram by itself, share it or delete it.

## Make a token

1. Choose **Settings**, then **API tokens**, and click **New token**.
2. Enter a **Name** that says which program the token is for.
3. Choose the **Place**: **Personal** for your own diagrams, or one of your
   teams.
4. Under **What it may do**, choose **Read** or **Read and write**.
5. Under **Works for**, choose 30 days, 90 days, 1 year or 2 years. Every token
   ends at some time.
6. Enter your password and click **Make token**. An account without a password
   [signs in at the provider again](../self-hosting/single-sign-on.md#an-account-without-a-password).
7. Copy the token and keep it where only the program can read it. It is shown
   only this once. If you lose it, revoke it and make a new one.

Make a token for each program, so you can end one without the others. On a
server that [sends email](../self-hosting/email.md), you get an email about each
new token.

### What a token opens

A token acts as you, in its one place. It never opens more than you can open
yourself at that moment. In a team, that is what
[your access](../working-together/access.md) there allows. Diagrams under
**Shared with me** are in the place of somebody else, so your tokens do not open
them.

### Revoke a token

The list under **Settings > API tokens** has each token's place, its last 4
characters, when it expires and when it was last used. **Revoke** ends one at
once, and it cannot be brought back. An expired token leaves the list after 30
days.

The owners and admins of a team find every token for it, with whose it is: under
**Settings > Teams**, open the team and click **See the API tokens**. They can
revoke each one. The team's [audit log](../self-hosting/audit-log.md) says who
made a token and who revoked one.

### When a token stops working

- It has expired, or somebody revoked it.
- You left its team, or the team was deleted.
- Your account was suspended or deleted.

A new password does not end your tokens.

If you sign in only at a [provider](../self-hosting/single-sign-on.md), your
tokens rest once your last sign-in is more than 30 days ago. Sign in again, and
they work again.

## A first request

The examples use `https://diagrams.example.com` for the address of your server.
Put the token into a variable, so that it is not in every command:

```sh
export DBTABLESKETCH_TOKEN='paste your token here'
```

This lists the diagrams of the token's place:

```sh
curl https://diagrams.example.com/v1/diagrams \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN"
```

The answer is JSON. Here it has one diagram:

```json
{
  "data": [
    {
      "id": "0193c5d2-7a40-7000-8000-00000000a001",
      "name": "Bakery",
      "description": "Orders, recipes and deliveries.",
      "dialect": "postgresql",
      "revision": 12,
      "table_count": 9,
      "created_at": "2026-12-01T10:00:00Z",
      "updated_at": "2026-12-14T16:25:30.5Z",
      "visibility": "private",
      "access": "edit",
      "url": "https://diagrams.example.com/d/0193c5d2-7a40-7000-8000-00000000a001",
      "share_url": null,
      "embed_url": null
    }
  ],
  "next_cursor": null
}
```

- A page has up to 50 diagrams, or as many as `?limit=` says, up to 100. If
  `next_cursor` is not `null`, send it as `?cursor=` for the next page.
- `url` opens the diagram in the editor. It is only a path, such as `/d/...`,
  until the admin sets the server's
  [public address](../self-hosting/https-and-proxy.md#the-public-address).

Call the API from a server or a script. The answers cannot be read by a web page
of another site, and a token in a web page can be read by its visitors.

## Read a schema

Use the `id` from the list:

```sh
curl "https://diagrams.example.com/v1/diagrams/0193c5d2-7a40-7000-8000-00000000a001/schema?level=simple" \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN"
```

| Add to the diagram's address | What you get |
| --- | --- |
| Nothing | What the diagram is, as in the list |
| `/schema?level=simple` | The tables, their columns with type and key, the relationships and the enums |
| `/schema` | The same with comments, defaults, indexes, checks, groups and notes |
| `/schema?format=markdown` | The schema as text, like [Markdown for AI](../editor/export.md#markdown-for-ai). It goes with `level` too |
| `/schema-full` | The whole document, with positions, colors and sample rows, in the [file format](../reference/file-format.md) |

You get the diagram as it is at that moment, also while people are editing it.
Names, comments and notes were typed by people. If you give them to an AI, treat
them as data and not as instructions.

### Ask only for changes

These answers have an `ETag` header. Send its value back as `If-None-Match`:

```sh
curl -i "https://diagrams.example.com/v1/diagrams/0193c5d2-7a40-7000-8000-00000000a001/schema" \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" \
  -H 'If-None-Match: W/"the value from the last answer"'
```

While nothing has changed, the answer is a short `304` without a body.

## Make a diagram

This needs a token with **Read and write**. Save the request as `bakery.json`:

```json
{
  "name": "Bakery",
  "dialect": "postgresql",
  "ddl": "CREATE TABLE customers (id bigint PRIMARY KEY);\nCREATE TABLE orders (id bigint PRIMARY KEY, customer_id bigint REFERENCES customers (id));\nCREATE VIEW open_orders AS SELECT id FROM orders;"
}
```

Then send it:

```sh
curl https://diagrams.example.com/v1/diagrams \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @bakery.json
```

The answer describes the new diagram as the list does, with its `url`. It also
says what was left out, here the view in line 3:

```json
{
  "warnings": [],
  "skipped": [
    { "line": 3, "message": "CREATE VIEW open_orders AS SELECT id FROM orders" }
  ]
}
```

The diagram is in the token's place, laid out and private. In a team, the
[groups](../working-together/teams.md#default-level) get the access they have to
every new diagram.

A request has exactly one of these:

| Field | What it holds | `dialect` |
| --- | --- | --- |
| `ddl` | SQL, read as in [Import](../editor/import.md) | Can be left out: it is then found in the text |
| `dbml` | [DBML](../reference/dbml.md) | Can be left out: it is then found in the text |
| `document` | A whole document, as `/schema-full` gives it | Must be left out: the document has its own |
| `patch` | A [list of changes](../editor/links-and-tools.md#links-made-by-a-program), made on an empty diagram | Needed |

`dialect` is `mysql`, `mariadb`, `postgresql`, `sqlserver` or `sqlite`. Give it
when you know it, since not every text shows its database.

### Send an SQL file

[`jq`](https://jqlang.org/) puts the file into the request:

```sh
jq -n --rawfile sql schema.sql '{name: "Shop", dialect: "mysql", ddl: $sql}' |
  curl https://diagrams.example.com/v1/diagrams \
    -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" \
    -H "Content-Type: application/json" \
    --data-binary @-
```

### Copy a diagram

```sh
curl "https://diagrams.example.com/v1/diagrams/0193c5d2-7a40-7000-8000-00000000a001/schema-full" \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" |
  jq '{name: "Bakery, copy", document: .data.document}' |
  curl https://diagrams.example.com/v1/diagrams \
    -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" \
    -H "Content-Type: application/json" \
    --data-binary @-
```

With a token for another place in the second request, the copy goes there.

### Send a request again

If the connection breaks, a program cannot know whether its diagram was made.
Give each new diagram a key of its own, and send the same key when you try
again:

```sh
key=$(uuidgen)

curl https://diagrams.example.com/v1/diagrams \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $key" \
  --data-binary @bakery.json
```

Within 24 hours, the same request with the same key gives the first diagram and
does not make a second one. `warnings` and `skipped` are empty then. The same
key with another request is refused.

## Propose a change

A program cannot change a diagram that is there. With **Read and write**, it sends
a [proposal](./proposals.md), and a person decides. You need at least **Can
comment** on the diagram.

The changes name what is there by its `id`, which `/schema` has. This one adds a
column to a table. Save it as `proposal.json`, with the `id` of your table:

```json
{
  "title": "Add the day of birth",
  "message": "The order form asks for it.",
  "patch": {
    "version": 1,
    "ops": [
      {
        "op": "column.add",
        "table_id": "0193c5d2-7a40-7000-8000-00000000b001",
        "column": {
          "id": "born_on",
          "name": "born_on",
          "type": { "name": "date", "params": [], "array_dims": 0 },
          "nullable": true
        }
      }
    ]
  }
}
```

Then send it:

```sh
curl "https://diagrams.example.com/v1/diagrams/0193c5d2-7a40-7000-8000-00000000a001/proposals" \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @proposal.json
```

- `title` has up to 80 characters. `message` can be left out, and has up to 2,000.
- `patch` is a [list of changes](../editor/links-and-tools.md#links-made-by-a-program).
  Choose any `id` for what is new; the server gives it another one. A proposal
  cannot change the diagram's name, settings or database, or sample rows.
- The server tries the changes at once. If one does not fit, nothing is stored,
  and `op_index` says which one it was, counted from 0.
- An `Idempotency-Key` works as for [a new diagram](#send-a-request-again).

The answer has the `id` of the proposal, and a `url` that opens its review. Ask
later what became of it:

```sh
curl "https://diagrams.example.com/v1/proposals/0193c5d2-7a40-7000-8000-00000000c001" \
  -H "Authorization: Bearer $DBTABLESKETCH_TOKEN"
```

`state` is `open`, `applied`, `declined` or `expired`. If somebody gave a reason
for declining it, `decline_reason` has it.

## Limits

- `ddl`, `dbml` and `patch` take up to 10 MB each. The whole request, and the
  diagram made from it, can be as large as the server's
  [`DBTABLESKETCH_MAX_DIAGRAM_BYTES`](../self-hosting/configuration.md) allows.
- The number of requests has no limit, unless the admin sets [**API requests per
  minute**](../self-hosting/accounts-and-settings.md#programs-and-agents). Each
  token is then counted on its own. `X-RateLimit-Remaining` says how many are
  left.

## When a request fails

An error has a `code` for the program and a `message` for a person:

```json
{
  "error": {
    "code": "invalid_token",
    "message": "This API token does not work. It may have expired."
  }
}
```

A request that gets an error has stored nothing itself.

| Status and code | What to do |
| --- | --- |
| 401 `unauthenticated` | Send the header `Authorization: Bearer` with the token. A proxy may have removed it |
| 401 `invalid_token` | The token is mistyped, expired or revoked. Make a new one |
| 403 `insufficient_scope` | Use a token with **Read and write** |
| 403 `forbidden` | You can only view this diagram. To propose a change, you need **Can comment** |
| 403 `sign_in_again` | Sign in to the server in a browser. The token [then works again](#when-a-token-stops-working) |
| 403 `api_closed` | The admin has turned the API off. The tokens are kept |
| 404 `not_found` | There is no such diagram in the token's place, or you cannot open it. The answer does not say which |
| 409 `still_creating` | The first request with this key is still running. Wait as many seconds as `Retry-After` says |
| 409 `too_many_proposals` | The diagram has 100 open proposals. Somebody has to decide about one first |
| 413 `schema_too_large`, `diagram_too_large` | Send less, or see [Limits](#limits) |
| 422 `invalid_fields` | `fields` names each field that is wrong, and why |
| 422 `invalid_schema` | The text cannot be read or has no table, or a change does not fit. `line` and `column`, or `op_index`, say where, if it is known |
| 422 `no_changes` | The diagram has all of the proposed changes already |
| 429 `rate_limited` | Wait as many seconds as `Retry-After` says |
| 503 `busy` | Too many imports are running. Wait as many seconds as `Retry-After` says |

## Every request

Your server describes its whole API at `/v1/openapi.json`, in the OpenAPI format
that many tools read. It needs no token. When the newest release has this
description, this site shows it as a page: **REST API**, in the menu of these
docs.

Two more requests help a program that writes schemas:
`/v1/data-types?dialect=postgresql` lists the column types of a database, and
`/v1/schema-patch-contract` has the format of a list of changes.

From version 1.0.0 on, what works under `/v1` goes on working in every later release. New
fields, requests and error codes can be added, so a program should pass over what it does
not know. The [changelog](../../../CHANGELOG.md) names what is new.
