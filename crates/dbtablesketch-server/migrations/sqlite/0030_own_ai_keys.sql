-- People's own AI keys (AI-13, decision D37). The admin decides whether people can use one, and which
-- addresses they can choose beside the public providers: a JSON list of objects with `id`, `name`,
-- `kind` and `address`, always read and saved whole.
ALTER TABLE assistant_settings ADD COLUMN own_keys_allowed BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE assistant_settings ADD COLUMN own_key_addresses TEXT NOT NULL DEFAULT '[]';

-- One key for each account. `provider` is an id of the list and never an address, `provider_name` is
-- its name when the key was saved, for the audit log. `encrypted_key` is encrypted with the instance
-- key for this account, kind and address. Deleting the user deletes their key.
CREATE TABLE assistant_own_keys (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    provider_name TEXT NOT NULL,
    model TEXT NOT NULL,
    encrypted_key TEXT NOT NULL,
    uses_instance BOOLEAN NOT NULL,
    last_failure_at TEXT,
    last_failure_status INTEGER,
    last_failure_code TEXT
);
