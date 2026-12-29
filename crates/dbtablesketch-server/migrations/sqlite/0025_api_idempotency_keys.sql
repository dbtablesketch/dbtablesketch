-- The Idempotency-Key of a request to the API (AP-06.6, decision D29): which diagram it made, so that
-- the same request sent again makes no second one. While `diagram_id` is NULL the request still runs.
-- A key goes with its token and with its diagram.
CREATE TABLE api_idempotency_keys (
    token_id TEXT NOT NULL REFERENCES api_tokens(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    body_hash TEXT NOT NULL,
    diagram_id TEXT REFERENCES diagrams(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (token_id, key)
);

CREATE INDEX api_idempotency_keys_diagram_id ON api_idempotency_keys (diagram_id);
