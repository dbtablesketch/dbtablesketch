-- Teams and access (TM-01 to TM-06, SV-10, SH-05, decision D24, "Teams and access" in
-- docs/plans/06-data-model.md): every table of it at once, also those a later feature fills.

CREATE TABLE teams (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL
);

CREATE TABLE team_members (
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
    PRIMARY KEY (team_id, user_id)
);

-- A person's level reads their teams.
CREATE INDEX team_members_user_id ON team_members (user_id);

-- `default_level` is what the group gets on a new diagram of the team, NULL for nothing.
CREATE TABLE user_groups (
    id TEXT PRIMARY KEY NOT NULL,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    default_level TEXT CHECK (default_level IN ('view', 'comment', 'edit', 'admin')),
    is_everyone BOOLEAN NOT NULL
);

CREATE INDEX user_groups_team_id ON user_groups (team_id);

-- A team has one group Everyone.
CREATE UNIQUE INDEX user_groups_everyone ON user_groups (team_id) WHERE is_everyone;

-- No rows for the group Everyone, whose members are read from `team_members`.
CREATE TABLE user_group_members (
    group_id TEXT NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (group_id, user_id)
);

-- A person's level reads their groups.
CREATE INDEX user_group_members_user_id ON user_group_members (user_id);

-- A folder is in one place: a team, or one person's own diagrams.
CREATE TABLE folders (
    id TEXT PRIMARY KEY NOT NULL,
    team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
    owner_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    CHECK ((team_id IS NULL) <> (owner_user_id IS NULL))
);

CREATE INDEX folders_team_id ON folders (team_id);
CREATE INDEX folders_owner_user_id ON folders (owner_user_id);

-- A diagram is in exactly one place: one person's own diagrams or a team. Every diagram that is
-- there stays its owner's, who also made it. SQLite cannot make a column nullable, so the table is
-- built again. `DROP TABLE` deletes the rows first, which with foreign keys on would also delete
-- every version, favorite, thumbnail and share image, so the server runs its migrations with foreign
-- keys off and checks them afterwards (`migrate_sqlite_file`).
CREATE TABLE diagrams_with_places (
    id TEXT PRIMARY KEY NOT NULL,
    owner_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    document TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    dialect TEXT NOT NULL,
    table_count INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    share_id TEXT,
    visibility TEXT NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public') AND (visibility = 'public') = (share_id IS NOT NULL)),
    team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
    folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
    creator_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT diagrams_one_place CHECK ((team_id IS NULL) <> (owner_user_id IS NULL))
);

INSERT INTO diagrams_with_places (id, owner_user_id, revision, document, name, description, dialect,
    table_count, created_at, updated_at, share_id, visibility, creator_user_id)
SELECT id, owner_user_id, revision, document, name, description, dialect, table_count, created_at,
    updated_at, share_id, visibility, owner_user_id
FROM diagrams;

DROP TABLE diagrams;
ALTER TABLE diagrams_with_places RENAME TO diagrams;

-- The indexes of 0004 and 0009, which went with the old table.
CREATE INDEX diagrams_owner_updated_at ON diagrams (owner_user_id, updated_at);
CREATE UNIQUE INDEX diagrams_share_id ON diagrams (share_id);

-- The list reads one team's diagrams, newest first.
CREATE INDEX diagrams_team_updated_at ON diagrams (team_id, updated_at);

-- Deleting a folder or a user finds the diagrams that name it.
CREATE INDEX diagrams_folder_id ON diagrams (folder_id);
CREATE INDEX diagrams_creator_user_id ON diagrams (creator_user_id);

-- A grant to a member of the diagram's team or to a guest; which of them is read from
-- `team_members`.
CREATE TABLE diagram_user_grants (
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    level TEXT NOT NULL CHECK (level IN ('view', 'comment', 'edit', 'admin')),
    PRIMARY KEY (diagram_id, user_id)
);

-- A person's level reads their grants.
CREATE INDEX diagram_user_grants_user_id ON diagram_user_grants (user_id);

CREATE TABLE diagram_group_grants (
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    group_id TEXT NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
    level TEXT NOT NULL CHECK (level IN ('view', 'comment', 'edit', 'admin')),
    PRIMARY KEY (diagram_id, group_id)
);

-- A person's level reads the grants of their groups.
CREATE INDEX diagram_group_grants_group_id ON diagram_group_grants (group_id);

-- An invitation to a team with a role, to a diagram with a level, or to the instance with neither.
-- The table holds only the SHA-256 hash of the link's token.
CREATE TABLE invitations (
    id TEXT PRIMARY KEY NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL COLLATE NOCASE,
    invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    team_id TEXT REFERENCES teams(id) ON DELETE CASCADE,
    role TEXT CHECK (role IN ('owner', 'admin', 'member')),
    diagram_id TEXT REFERENCES diagrams(id) ON DELETE CASCADE,
    level TEXT CHECK (level IN ('view', 'comment', 'edit', 'admin')),
    CHECK (team_id IS NULL OR diagram_id IS NULL),
    CHECK ((team_id IS NULL) = (role IS NULL)),
    CHECK ((diagram_id IS NULL) = (level IS NULL))
);

CREATE INDEX invitations_team_id ON invitations (team_id);
CREATE INDEX invitations_diagram_id ON invitations (diagram_id);
CREATE INDEX invitations_invited_by ON invitations (invited_by);

-- The token of a private embed ends with the session it came from, which `sessions` keeps under its
-- token's hash.
CREATE TABLE embed_tokens (
    token_hash TEXT PRIMARY KEY NOT NULL,
    diagram_id TEXT NOT NULL REFERENCES diagrams(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);

CREATE INDEX embed_tokens_diagram_id ON embed_tokens (diagram_id);
CREATE INDEX embed_tokens_session_id ON embed_tokens (session_id);

ALTER TABLE users ADD COLUMN suspended_at TEXT;
ALTER TABLE users ADD COLUMN last_sign_in_at TEXT;
