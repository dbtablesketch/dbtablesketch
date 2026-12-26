//! The statements of the grant repository and of a team's new diagram, the same on both databases.

use crate::features::access::grants::repository::Grantee;

/// The statements for one kind of grantee.
pub(super) struct GrantStatements {
    /// Counts the grantee `$2` in the team of the diagram `$1`: 0 for a personal one.
    pub(super) count_in_team: &'static str,
    /// Gives the grantee `$2` the level `$3` on the diagram `$1`, whatever they had.
    pub(super) upsert: &'static str,
    /// Takes the grant of the grantee `$2` on the diagram `$1` away.
    pub(super) delete: &'static str,
}

const USER_GRANTS: GrantStatements = GrantStatements {
    count_in_team: "SELECT COUNT(*) FROM diagrams \
         JOIN team_members ON team_members.team_id = diagrams.team_id \
         WHERE diagrams.id = $1 AND team_members.user_id = $2",
    upsert: "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES ($1, $2, $3) \
         ON CONFLICT (diagram_id, user_id) DO UPDATE SET level = excluded.level",
    delete: "DELETE FROM diagram_user_grants WHERE diagram_id = $1 AND user_id = $2",
};

const GROUP_GRANTS: GrantStatements = GrantStatements {
    count_in_team: "SELECT COUNT(*) FROM diagrams \
         JOIN user_groups ON user_groups.team_id = diagrams.team_id \
         WHERE diagrams.id = $1 AND user_groups.id = $2",
    upsert: "INSERT INTO diagram_group_grants (diagram_id, group_id, level) VALUES ($1, $2, $3) \
         ON CONFLICT (diagram_id, group_id) DO UPDATE SET level = excluded.level",
    delete: "DELETE FROM diagram_group_grants WHERE diagram_id = $1 AND group_id = $2",
};

/// The statements for this grantee, and the id they take as `$2`.
pub(super) fn grant_statements(grantee: Grantee<'_>) -> (GrantStatements, &str) {
    match grantee {
        Grantee::User(user_id) => (USER_GRANTS, user_id),
        Grantee::Group(group_id) => (GROUP_GRANTS, group_id),
    }
}

/// Gives the new diagram `$1` of the team `$2` what each group gets by default (TM-05.4).
pub(super) const INSERT_DEFAULT_GRANTS: &str = "INSERT INTO diagram_group_grants (diagram_id, group_id, level) \
     SELECT $1, id, default_level FROM user_groups \
     WHERE team_id = $2 AND default_level IS NOT NULL";

/// Gives the creator `$2` of the new diagram `$1` of a team admin on it (TM-02.5).
pub(super) const INSERT_CREATOR_GRANT: &str =
    "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES ($1, $2, 'admin')";
