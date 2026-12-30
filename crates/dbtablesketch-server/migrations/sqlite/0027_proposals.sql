-- Proposals (PR-01, decision D30, "Proposals" in docs/plans/06-data-model.md): a patch that a program
-- sent, kept beside the diagram until a person applies or declines it. Storing or closing one is no
-- change of the diagram, so it moves neither `revision` nor `updated_at`.
--
-- `patch` has the operations with the ids the server gave, and `first_changes` the listed changes with
-- their old values when it was sent, both as JSON and possibly long, so no list reads them. The counts
-- are of the same moment. An open proposal whose `expires_at` is not after now is expired, which is
-- stored nowhere. Deleting an account keeps its proposals and decisions without a person, and deleting
-- the version an apply tagged keeps the proposal.
CREATE TABLE proposals (
    id TEXT PRIMARY KEY NOT NULL,
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT,
    patch TEXT NOT NULL,
    first_changes TEXT NOT NULL,
    added_count INTEGER NOT NULL,
    changed_count INTEGER NOT NULL,
    removed_count INTEGER NOT NULL,
    layout_count INTEGER NOT NULL,
    sent_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    sent_through TEXT NOT NULL CHECK (sent_through IN ('api', 'mcp')),
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('open', 'applied', 'declined')),
    closed_at TEXT,
    closed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    decline_reason TEXT,
    applied_revision INTEGER,
    applied_version_id TEXT REFERENCES diagram_versions(id) ON DELETE SET NULL,
    CHECK ((state = 'open') = (closed_at IS NULL)),
    CHECK (state <> 'open' OR closed_by IS NULL),
    CHECK (state = 'declined' OR decline_reason IS NULL),
    CHECK ((state = 'applied') = (applied_revision IS NOT NULL)),
    CHECK (state = 'applied' OR applied_version_id IS NULL)
);

-- The lists read a diagram's proposals, newest first: the ids are UUIDs v7 (PR-02.1).
CREATE INDEX proposals_diagram_id ON proposals (diagram_id, id);

-- The open ones are counted for the badge and for the limit (PR-01.4).
CREATE INDEX proposals_open ON proposals (diagram_id, expires_at) WHERE state = 'open';

-- Deleting a user or a version finds the proposals that name it.
CREATE INDEX proposals_sent_by ON proposals (sent_by);
CREATE INDEX proposals_closed_by ON proposals (closed_by);
CREATE INDEX proposals_applied_version_id ON proposals (applied_version_id);

-- A key of a request to the API can have made a proposal instead of a diagram (AP-07.3). While both are
-- NULL the request still runs. The key goes with its proposal too.
ALTER TABLE api_idempotency_keys ADD COLUMN proposal_id TEXT
    REFERENCES proposals(id) ON DELETE CASCADE
    CHECK (proposal_id IS NULL OR diagram_id IS NULL);

CREATE INDEX api_idempotency_keys_proposal_id ON api_idempotency_keys (proposal_id);
