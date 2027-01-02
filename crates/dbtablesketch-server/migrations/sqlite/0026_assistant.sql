-- The assistant (AI-01, AI-11, decision D32): the provider the instance admin set up, in the one row
-- with id 1. Without it the assistant is as on a new instance, off. `encrypted_key` is encrypted with
-- the instance key for this kind and address, and NULL when the provider needs none. The server writes
-- the last failure by itself, so a save of the page leaves those three columns alone.
CREATE TABLE assistant_settings (
    id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
    is_on BOOLEAN NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('openai_compatible', 'anthropic')),
    address TEXT NOT NULL,
    model TEXT NOT NULL,
    encrypted_key TEXT,
    max_answer_tokens INTEGER NOT NULL,
    reasoning_effort TEXT,
    messages_per_day INTEGER,
    last_failure_at TEXT,
    last_failure_status INTEGER,
    last_failure_code TEXT
);

-- How much each person asked on a day in UTC (`2026-12-30`), numbers only: no table holds a message or
-- an answer. The tokens are what the provider told. Deleting the user deletes their numbers.
CREATE TABLE assistant_usage (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    messages INTEGER NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
);

-- Rows past their 30 days are found by their day.
CREATE INDEX assistant_usage_day ON assistant_usage (day);
