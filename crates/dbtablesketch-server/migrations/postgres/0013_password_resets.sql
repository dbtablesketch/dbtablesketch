-- Links to set a new password by mail (AC-05, decision D25): one for each person, so a newer link
-- replaces the older one. The mail holds a random token and this table only its SHA-256 hash. `email`
-- is the address the link went to: it stops working when the account gets another one. Deleting a user
-- deletes their link.
CREATE TABLE password_resets (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- When the person showed that they read the mail of the account's address, NULL until then.
ALTER TABLE users ADD COLUMN email_confirmed_at TEXT;
