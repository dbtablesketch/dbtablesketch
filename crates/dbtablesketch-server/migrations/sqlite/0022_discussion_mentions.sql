-- Who a message mentions (DS-09, decision D27): an account that its text names as `@{<user id>}`.
-- `stored_at_count` is the diagram's `discussion_count` of the write that mentioned the person, which
-- for a changed message is a later one than the message's own. A mention counts as unread until
-- `is_read`, also when it was there before the person first looked at the diagram's discussions.
CREATE TABLE discussion_mentions (
    message_id TEXT NOT NULL REFERENCES discussion_messages(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stored_at_count INTEGER NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (message_id, user_id)
);

-- The badges find what mentions a person and is unread, and deleting a user finds their mentions.
CREATE INDEX discussion_mentions_user_id ON discussion_mentions (user_id, is_read);
