-- Live editing (RT-04, RT-07, decision D26, "Real-time editing" in docs/plans/06-data-model.md): the
-- confirmed changes of a diagram in their order. `revision` in `diagrams` counts every one of them,
-- and `document_revision` is the one the stored document has. The batches after it are not in the
-- document yet, so whoever reads a document runs them on it.
ALTER TABLE diagrams ADD COLUMN document_revision INTEGER NOT NULL DEFAULT 1;
UPDATE diagrams SET document_revision = revision;

-- `batch` is the operations with what running them made, and `written_fields` which fields they
-- wrote, both as JSON. Deleting an account keeps its batches without a person.
CREATE TABLE diagram_batches (
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    batch_id TEXT NOT NULL,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    batch TEXT NOT NULL,
    written_fields TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (diagram_id, revision)
);

-- A batch sent again is found by its id, and stored once (RT-04.7).
CREATE UNIQUE INDEX diagram_batches_batch_id ON diagram_batches (diagram_id, batch_id);

-- Deleting a user finds their batches.
CREATE INDEX diagram_batches_user_id ON diagram_batches (user_id);
