# 13 - The assistant's answers (browser to server)

Status: draft (2026-12-30)

How the browser asks the assistant a question about a diagram and reads the
answer while it is written. Server mode only (D32). The server's side is in
`crates/dbtablesketch-server/src/features/assistant/` (`answering.rs`,
`answer_events.rs`); the panel that asks is the task `assistant-panel`.

## The question

`POST /api/diagrams/{diagram_id}/assistant/answers` with a session, as JSON:

| Field | What it holds |
| --- | --- |
| `provider_host` | The host, with its port when it has one, that the person agreed to (AI-01.6) |
| `revision` | The last revision the editor has confirmed, after its own waiting changes are stored |
| `messages` | The chat, oldest first, each with `author` (`person` or `assistant`) and `text`; the last one is the question |
| `selected_table_ids` | The ids of the selected tables; may be left out |

Any other field is refused, so nobody who asks can name a model, an address
or a header. The server keeps nothing between two questions: the browser
sends the chat again each time.

## Refusals

Before the stream begins the server answers with a status and the usual
`{"error": {"code", "message"}}`, and the provider gets no request. The first
one that holds is the answer:

| Status | Code | When |
| --- | --- | --- |
| 401 | `unauthenticated` | No session; an API token is none |
| 404 | `not_found` | The assistant is off: the same answer as for a path nobody has |
| 404, 403 | `not_found`, `forbidden` | No level on the diagram, or one below edit |
| 413, 400 | `body_too_large`, `invalid_json` | A body over 2 MiB, or not the object above |
| 409 | `provider_changed` | `provider_host` is not where questions go now: show the notice again |
| 409 | `assistant_answering` | The person's last question is still being answered, in any tab |
| 503 | `busy` | 20 answers are open on the server; has `Retry-After` |
| 409 | `revision_conflict` | The stored diagram is older than `revision` |
| 422 | `invalid_fields` | The last message is empty, not the person's, or longer than 10,000 characters |

After Stop the place of the old answer is free as soon as the server notices
that the connection is gone. A question sent at that moment can still get
`assistant_answering`, so the panel tries it once more after a short wait.

## The stream

The answer is 200 with `text/event-stream`, read with `fetch`. Each event is
`data: ` with one line of JSON and an empty line after it. A line that begins
with `:` is a sign of life, sent every 15 seconds, and is passed over.

| `type` | Fields | Meaning |
| --- | --- | --- |
| `text` | `text` | The next characters of the text, put right behind the ones before |
| `part` | `part_count`, `added_table_count` | One more part of the suggestion fits; the counts are of all parts so far |
| `findings` | `findings`: `title`, `reason`, `table_ids`, `unknown_tables` | More findings, beside the earlier ones |
| `layout` | `table_ids`, `group_ids` | What to arrange, in place of an earlier one; both empty is the whole diagram |
| `suggestion` | `ops`, `added_table_count`, `revision` | All parts as one patch, once, at the end; none when nothing changes |
| `left_out` | `reasons` | The parts that did not fit the diagram, one reason for each |
| `cut_off` | none | The answer reached its longest length |
| `failed` | `code`, `message` | The answer failed; `message` is for the person |
| `ended` | `messages_left` | Always the last event; `null` when there is no limit for a day |

- `suggestion` and `left_out` come before `cut_off` and `failed`, so what was
  complete stays after a failure. The browser reviews `ops` with
  `patch.review` on the document it has by then and applies them with that
  `digest`.
- `failed` has one of the provider's codes (AI-11.3), or `busy`, `internal`,
  `unauthenticated`, `forbidden` or `not_found`. When the person lost their
  session or their level while the answer ran, no `suggestion` comes.
- A stream that ends without `ended` broke off: the connection was lost or
  the server stopped.
- Closing the connection stops the answer and the request to the provider.

## Bounds

- 20 requests to the provider and 10 minutes for one question, then
  `assistant_timeout`; 10 seconds to connect and 120 without a byte (AI-11.5).
- `assistant_busy` is tried once more by the server while the browser got
  nothing of the answer yet, after `Retry-After` when that is at most 20
  seconds, else after 2 (AI-11.4).
