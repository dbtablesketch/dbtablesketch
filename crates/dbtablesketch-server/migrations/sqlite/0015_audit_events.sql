-- Who did what with access, teams, accounts and settings (SV-12, decision D25). An event is written in
-- the transaction of its change and never changed. It holds ids, never a person's name or email:
-- `actor_user_id`, `subject_id` and `concerned_user_id` have no foreign key, so they stay after an account is deleted.
-- `concerned_user_id` is the other person an event is about, when there is one: the subject itself, or
-- whose level changed or who tagged a version. The log is filtered by either of the two.
-- `actor_user_id` is NULL for the operator and for a failed sign-in, `team_id` for an event of the instance, and
-- `client_address` for one of a team, which stores none. `at` always has six digits after the second,
-- so its text sorts by time.
CREATE TABLE audit_events (
    id TEXT PRIMARY KEY NOT NULL,
    at TEXT NOT NULL,
    actor_user_id TEXT,
    kind TEXT NOT NULL,
    subject_type TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    details TEXT NOT NULL,
    concerned_user_id TEXT,
    team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
    client_address TEXT,
    CHECK (team_id IS NULL OR client_address IS NULL)
);

-- The newest first of one team, and of the instance, whose `team_id` is NULL.
CREATE INDEX audit_events_team_at ON audit_events (team_id, at, id);

-- Old events are deleted by age.
CREATE INDEX audit_events_at ON audit_events (at);
