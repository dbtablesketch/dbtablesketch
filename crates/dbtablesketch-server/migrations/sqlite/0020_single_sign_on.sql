-- Signing in through the organization's provider (TM-08, TM-10, decision D25, "Email, single sign-on
-- and the audit log" in docs/plans/06-data-model.md).

-- An account the provider made has no password. SQLite cannot make a column null-able, so it is copied
-- to a new one that takes its name. The table is not built again: dropping `users` would take
-- everything that hangs on it along.
ALTER TABLE users ADD COLUMN password_hash_or_none TEXT;
UPDATE users SET password_hash_or_none = password_hash;
ALTER TABLE users DROP COLUMN password_hash;
ALTER TABLE users RENAME COLUMN password_hash_or_none TO password_hash;

-- A session says how it started, and when its person signed in at the provider again to show that it is
-- still them (TM-08.9), NULL when they never did. Every session there was came from a password.
ALTER TABLE sessions ADD COLUMN signed_in_with TEXT NOT NULL DEFAULT 'password'
    CHECK (signed_in_with IN ('password', 'provider'));
ALTER TABLE sessions ADD COLUMN signed_in_again_at TEXT;

-- Who a person is at the provider: the issuer and the subject together, never the email. An account
-- has one identity of an issuer.
CREATE TABLE external_identities (
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    connected_at TEXT NOT NULL,
    PRIMARY KEY (issuer, subject)
);

-- Deleting a user finds their identities.
CREATE UNIQUE INDEX external_identities_user_id ON external_identities (user_id, issuer);

-- A sign-in at the provider that is under way (TM-08.3). `state_hash` is the SHA-256 of the `state` the
-- browser brings back, `browser_token_hash` that of the cookie of the browser that started. `issuer` is
-- the provider it was sent to, and `client_address` bounds how many one address can have. `next` is the
-- page to open afterwards. `purpose` is what the identity is for, and `session_token_hash` the session
-- that connects it or shows again whose it is, NULL for signing in; the attempt ends with it.
-- `invitation_token_hash` is that of the invitation it started
-- from, NULL without one; the invitation is looked up again when the browser is back, so it may be gone.
CREATE TABLE sign_in_attempts (
    state_hash TEXT PRIMARY KEY NOT NULL,
    browser_token_hash TEXT NOT NULL,
    issuer TEXT NOT NULL,
    nonce TEXT NOT NULL,
    pkce_verifier TEXT NOT NULL,
    next TEXT NOT NULL,
    client_address TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('sign_in', 'connect', 'sign_in_again')),
    session_token_hash TEXT REFERENCES sessions(token_hash) ON DELETE CASCADE,
    invitation_token_hash TEXT,
    expires_at TEXT NOT NULL,
    CHECK ((purpose = 'sign_in') = (session_token_hash IS NULL))
);

-- Ending a session finds its attempts, and cleaning up the old ones.
CREATE INDEX sign_in_attempts_session_token_hash ON sign_in_attempts (session_token_hash);
CREATE INDEX sign_in_attempts_expires_at ON sign_in_attempts (expires_at);

-- The values of the provider's claim whose people a team takes (TM-10), each with the role they get.
CREATE TABLE team_claim_values (
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    value TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    PRIMARY KEY (team_id, value)
);

-- A sign-in looks for the teams of its values.
CREATE INDEX team_claim_values_value ON team_claim_values (value);

-- The provider changes and ends only the memberships it made, and it never makes an owner.
ALTER TABLE team_members ADD COLUMN is_from_provider BOOLEAN NOT NULL DEFAULT FALSE
    CHECK (NOT is_from_provider OR role <> 'owner');
