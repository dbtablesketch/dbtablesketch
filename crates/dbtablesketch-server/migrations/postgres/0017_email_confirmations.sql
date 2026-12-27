-- Links to confirm the address of an account (AC-06, decision D25): one for each person, so a newer
-- link replaces the older one. The mail holds a random token and this table only its SHA-256 hash.
-- `email` is the address the link went to: it confirms no other. Changing the account's address
-- deletes the link, and so does deleting the user. `users.email_confirmed_at` came with 0013.
CREATE TABLE email_confirmations (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
