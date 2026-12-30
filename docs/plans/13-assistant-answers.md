# 13 - The assistant's answers (browser to server)

Status: draft (2026-12-30)

How the browser asks the assistant a question about a diagram and reads the
answer while it is written. Server mode only (D32). The server's side is in
`crates/dbtablesketch-server/src/features/assistant/` (`answering.rs`,
`answer_events.rs`); the panel that asks is the task `assistant-panel`.

## Whether there is one

`GET /api/auth/session` has `"assistant": {"host", "model", "messages_left"}` beside `user`
while the assistant is on and can work, and no such field otherwise. It is for
the person who is signed in, whoever they are: anybody with an account can
have a diagram of their own. `host` is what the question sends back as
`provider_host`. `messages_left` is how many messages this person has left today
(AI-11.6), and is left out when there is no limit. No other setting is there, and
nothing for who is signed out.

## The question

`POST /api/diagrams/{diagram_id}/assistant/answers` with a session, as JSON:

| Field | What it holds |
| --- | --- |
| `provider_host` | The host, with its port when it has one, that the person agreed to (AI-01.6) |
| `revision` | The last revision the editor has confirmed, after its own waiting changes are stored |
| `messages` | The chat, oldest first, each with `author` (`person` or `assistant`) and `text`; the last one is the question |
| `selected_table_ids` | The ids of the selected tables; may be left out |
| `is_review` | `true` for Review schema: the request then has the counted naming styles and the current issues too (AI-04.1); may be left out |
| `suggested_ops` | Only after `cut_off`, for Continue: the `ops` of the `suggestion` that came before it |

Any other field is refused, so nobody who asks can name a model, an address
or a header. The server keeps nothing between two questions: the browser
sends the chat again each time.

### Continue

An answer that ended with `cut_off` goes on with a new question: the chat
with the text so far as the assistant's message, a last message of the person
such as "Continue", and `suggested_ops`. The server runs these operations
again on the stored diagram, as it would the model's, and trusts nothing in
them. The model gets the diagram with these changes, whose ids it can use,
and is told to suggest only the rest.

- The new `suggestion` has the old changes too, with new ids, and takes the
  place of the old one. They count as one part in `part_count`, and for the
  500 tables and the 10 MB.
- Once the person has applied the old suggestion, `suggested_ops` is left
  out: the diagram has the changes then.
- When the new answer is refused or its stream breaks off, the old suggestion
  is still good, so the panel keeps it until a new one is there.
- It is a message of the day like any other.

## Refusals

Before the stream begins the server answers with a status and the usual
`{"error": {"code", "message"}}`, and the provider gets no request. The first
one that holds is the answer:

| Status | Code | When |
| --- | --- | --- |
| 401 | `unauthenticated` | No session; an API token is none |
| 404 | `not_found` | The assistant is off: the same answer as for a path nobody has |
| 404, 403 | `not_found`, `forbidden` | No level on the diagram, or one below edit |
| 413, 400 | `body_too_large`, `invalid_json` | A body over 12 MiB, or not the object above |
| 409 | `provider_changed` | `provider_host` is not where questions go now: show the notice again |
| 429 | `assistant_limit_reached` | The person has no message left today; `Retry-After` has the seconds until midnight UTC |
| 409 | `assistant_answering` | The person's last question is still being answered, in any tab |
| 503 | `busy` | 20 answers are open on the server; has `Retry-After` |
| 409 | `revision_conflict` | The stored diagram is older than `revision` |
| 422 | `invalid_fields` | The last message is empty, not the person's, or longer than 10,000 characters; or `suggested_ops` do not fit the diagram (any more), with the field's code `suggestion_does_not_fit` |

After Stop the place of the old answer is free as soon as the server notices
that the connection is gone, which takes less than a second (AI-07.5). The
panel sends the next question no sooner than one second after Stop, and never
sends one twice by itself. When the server still says `assistant_answering`, the
message is back in the field with the reason and Try again.

## The stream

The answer is 200 with `text/event-stream`, read with `fetch`. Each event is
`data: ` with one line of JSON and an empty line after it. A line that begins
with `:` is a sign of life, sent every 15 seconds, and is passed over.

| `type` | Fields | Meaning |
| --- | --- | --- |
| `text` | `text` | The next characters of the text, put right behind the ones before |
| `part` | `ops`, `part_count`, `added_table_count` | One more part of the suggestion fits: its own operations with the ids the model gave; the counts are of all parts so far |
| `findings` | `findings`: `title`, `reason`, `table_ids`, `unknown_tables`, and `ops` or `change_problem` | More findings, beside the earlier ones |
| `layout` | `table_ids`, `group_ids` | What to arrange, in place of an earlier one; both empty is the whole diagram |
| `suggestion` | `ops`, `added_table_count`, `revision` | All parts as one patch, once, at the end; none when nothing changes |
| `left_out` | `reasons` | The parts that did not fit the diagram, one reason for each |
| `cut_off` | none | The answer reached its longest length |
| `failed` | `code`, `message` | The answer failed; `message` is for the person |
| `ended` | `messages_left` | Always the last event, with the messages the person has left today; `null` when there is no limit |

- `suggestion` and `left_out` come before `cut_off` and `failed`, so what was
  complete stays after a failure. The browser reviews `ops` with
  `patch.review` on the document it has by then and applies them with that
  `digest`.
- The `ops` of the parts are for an answer without its last events, which the
  person stopped or whose stream broke off: together, after `suggested_ops` when
  there were any, they are its suggestion. Their new objects have no ids of
  their own yet, so `patch.review` with `gives_ids` gives them once. After
  `failed` only a `suggestion` counts, since who lost their level gets none.
- The `ops` of a finding are what puts it right (AI-04.3). The server tried them
  alone on the diagram of the question, by the same rules and bounds as a
  suggestion, and what they make has its ids for good. `change_problem` says in
  place of them why the model's change does not run. Both are left out for a
  finding without a change and for one with `unknown_tables`, whose change is
  not tried. The changes of all findings of an answer have at most 10 MB
  together, and they are no part of the `suggestion`.
- `failed` has one of the provider's codes (AI-11.3), or `busy`, `internal`,
  `unauthenticated`, `forbidden`, `not_found` or `assistant_limit_reached`.
  When the person lost their session or their level while the answer ran, or
  another server counted their last message of the day meanwhile, no
  `suggestion` comes.
- A message counts for the day once a text, a part, findings or a layout is
  there, and it belongs to the day on which it was asked (AI-11.6).
- A stream that ends without `ended` broke off: the connection was lost or
  the server stopped.
- Closing the connection stops the answer and the request to the provider.

## Bounds

- 20 requests to the provider and 10 minutes for one question, then
  `assistant_timeout`; 10 seconds to connect and 120 without a byte (AI-11.5).
- `assistant_busy` is tried once more by the server while the browser got
  nothing of the answer yet, after `Retry-After` when that is at most 20
  seconds, else after 2 (AI-11.4).
