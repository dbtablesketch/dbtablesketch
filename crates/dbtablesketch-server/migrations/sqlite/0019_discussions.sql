-- Discussions (DS-01, decision D27, "Discussions" in docs/plans/06-data-model.md): threads and their
-- messages, beside the document and never in it. Writing one is no change of the diagram, so it moves
-- neither `revision` nor `updated_at`.
--
-- `discussion_count` goes up by one with each write in the diagram's discussions, while its row is
-- locked. No route under a share id or of an embed reads it.
ALTER TABLE diagrams ADD COLUMN discussion_count INTEGER NOT NULL DEFAULT 0;

-- A thread hangs on an object of the document by its id, or on the whole diagram, whose `anchor_id` is
-- NULL. `last_anchor_name` is the name the object had when it was deleted. `resolved_at` is NULL while
-- the thread is open. `last_message_number` is the highest number a message of it ever had, so none is
-- given twice, and `newest_stored_at_count` the `stored_at_count` of its newest message. Deleting an
-- account keeps its threads without a person.
CREATE TABLE discussion_threads (
    id TEXT PRIMARY KEY NOT NULL,
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    anchor_kind TEXT NOT NULL CHECK (anchor_kind IN ('table', 'group', 'note', 'diagram')),
    anchor_id TEXT,
    last_anchor_name TEXT,
    started_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT,
    resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    last_message_number INTEGER NOT NULL,
    newest_stored_at_count INTEGER NOT NULL,
    CHECK ((anchor_kind = 'diagram') = (anchor_id IS NULL)),
    CHECK (resolved_at IS NOT NULL OR resolved_by IS NULL)
);

-- The list reads a diagram's open or resolved threads by their newest message (DS-03).
CREATE INDEX discussion_threads_open
    ON discussion_threads (diagram_id, newest_stored_at_count) WHERE resolved_at IS NULL;
CREATE INDEX discussion_threads_resolved
    ON discussion_threads (diagram_id, newest_stored_at_count) WHERE resolved_at IS NOT NULL;

-- Deleting a user finds the threads they started or resolved.
CREATE INDEX discussion_threads_started_by ON discussion_threads (started_by);
CREATE INDEX discussion_threads_resolved_by ON discussion_threads (resolved_by);

-- `number` is the message's place in its thread, and `stored_at_count` the diagram's
-- `discussion_count` it was stored at. `text` is what was typed, NULL for a deleted first message that
-- has answers. Deleting an account keeps its messages without a person.
CREATE TABLE discussion_messages (
    id TEXT PRIMARY KEY NOT NULL,
    thread_id TEXT NOT NULL REFERENCES discussion_threads(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    text TEXT,
    created_at TEXT NOT NULL,
    edited_at TEXT,
    stored_at_count INTEGER NOT NULL,
    UNIQUE (thread_id, number)
);

-- Deleting a user finds their messages.
CREATE INDEX discussion_messages_author_user_id ON discussion_messages (author_user_id);

-- The number of the last message a person has read in a thread.
CREATE TABLE discussion_reads (
    thread_id TEXT NOT NULL REFERENCES discussion_threads(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_number INTEGER NOT NULL,
    PRIMARY KEY (thread_id, user_id)
);

-- Deleting a user finds their marks.
CREATE INDEX discussion_reads_user_id ON discussion_reads (user_id);

-- Every message whose `stored_at_count` is up to `read_before` counts as read for the person. It is a
-- count and no time: a message can be stored after a mark and still have an older time.
CREATE TABLE diagram_discussion_reads (
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_before INTEGER NOT NULL,
    PRIMARY KEY (diagram_id, user_id)
);

-- Deleting a user finds their marks.
CREATE INDEX diagram_discussion_reads_user_id ON diagram_discussion_reads (user_id);
