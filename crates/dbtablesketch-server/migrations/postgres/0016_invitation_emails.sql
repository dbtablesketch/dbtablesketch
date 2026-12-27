-- What became of the mail of an invitation (TM-09). NULL for the invitations made before this column. The
-- mail itself waits in memory only (decision D25), so every 'queued' is 'not_sent' after a start.
ALTER TABLE invitations ADD COLUMN email_status TEXT
    CHECK (email_status IN ('queued', 'sent', 'not_sent'));
