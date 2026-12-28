-- The threads of one object, open or resolved, by their newest message (DS-03.2). A change that takes
-- the object out of the document finds them too, and gives them the name it had (DS-05.1).
CREATE INDEX discussion_threads_anchor
    ON discussion_threads (diagram_id, anchor_kind, anchor_id, newest_stored_at_count);
