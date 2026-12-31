-- Canvas threads (DS-11 to DS-13, decision D36, "Discussions" in docs/plans/06-data-model.md): threads
-- with a pin, beside the discussions, which have none. One is never made into the other.
--
-- `pin_x` and `pin_y` count from the top left corner of the table or group the thread is about, and from
-- the canvas's zero when it is about the whole diagram. A note has no pins.
ALTER TABLE discussion_threads ADD COLUMN pin_x DOUBLE PRECISION;
ALTER TABLE discussion_threads ADD COLUMN pin_y DOUBLE PRECISION
    CHECK ((pin_x IS NULL) = (pin_y IS NULL))
    CHECK (pin_x IS NULL OR anchor_kind <> 'note');

-- Where the pin was on the canvas when its object was last deleted, written with `last_anchor_name`.
ALTER TABLE discussion_threads ADD COLUMN last_spot_x DOUBLE PRECISION;
ALTER TABLE discussion_threads ADD COLUMN last_spot_y DOUBLE PRECISION
    CHECK ((last_spot_x IS NULL) = (last_spot_y IS NULL))
    CHECK (last_spot_x IS NULL OR pin_x IS NOT NULL);

-- Mark all as read keeps the two apart: `read_before` is for the discussions from now on, and this one
-- for the canvas threads.
ALTER TABLE diagram_discussion_reads
    ADD COLUMN canvas_threads_read_before BIGINT NOT NULL DEFAULT 0;
UPDATE diagram_discussion_reads SET canvas_threads_read_before = read_before;
