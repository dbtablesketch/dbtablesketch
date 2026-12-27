-- What people chose about the mails they get (AC-06, decision D25): a row for each kind somebody turned
-- off, or on again. A kind without a row follows its default, which is in the server's registry, and
-- so a kind that comes later needs no migration. Deleting the user deletes their choices.
CREATE TABLE notification_choices (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    is_on BOOLEAN NOT NULL,
    PRIMARY KEY (user_id, kind)
);
