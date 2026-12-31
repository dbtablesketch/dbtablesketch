-- Locked diagrams (DM-12, decision D33): `settings.locked` of the document, beside the other fields of the
-- diagram list and written with them at each save and each batch. No document from before has the field, so
-- every diagram starts as not locked. A table's own lock is in the layout and is another thing.
ALTER TABLE diagrams ADD COLUMN is_locked BOOLEAN NOT NULL DEFAULT FALSE;
