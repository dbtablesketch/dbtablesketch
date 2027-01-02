//! The statements of the grant repository and of a team's new diagram, the same on both databases.

use std::collections::HashMap;

use super::team_sql::stored_role;
use crate::error::AppError;
use crate::features::access::grants::access_list::{
    GroupAccess, StoredAccess, StoredGroupGrant, StoredPerson,
};
use crate::features::access::grants::repository::{Grantee, GranteeStanding};
use crate::features::access::level::AccessLevel;
use crate::features::invitations::invitation::Invitation;

/// The statements for one kind of grantee.
pub(super) struct GrantStatements {
    /// What the grantee `$2` is to the diagram `$1`, one text that [`grantee_standing`] reads.
    pub(super) select_standing: &'static str,
    /// The level of the grant of the grantee `$2` on the diagram `$1`, no row without one.
    pub(super) select_level: &'static str,
    /// Gives the grantee `$2` the level `$3` on the diagram `$1`, whatever they had.
    pub(super) upsert: &'static str,
    /// Takes the grant of the grantee `$2` on the diagram `$1` away and answers its level.
    pub(super) delete: &'static str,
}

const USER_GRANTS: GrantStatements = GrantStatements {
    select_standing: "SELECT CASE \
         WHEN EXISTS (SELECT 1 FROM diagrams \
         JOIN team_members ON team_members.team_id = diagrams.team_id \
         WHERE diagrams.id = $1 AND team_members.user_id = $2) THEN 'in_team' \
         WHEN EXISTS (SELECT 1 FROM diagram_user_grants \
         WHERE diagram_id = $1 AND user_id = $2) THEN 'guest' \
         ELSE 'outsider' END",
    select_level: "SELECT level FROM diagram_user_grants WHERE diagram_id = $1 AND user_id = $2",
    upsert: "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES ($1, $2, $3) \
         ON CONFLICT (diagram_id, user_id) DO UPDATE SET level = excluded.level",
    delete: "DELETE FROM diagram_user_grants WHERE diagram_id = $1 AND user_id = $2 RETURNING level",
};

const GROUP_GRANTS: GrantStatements = GrantStatements {
    select_standing: "SELECT CASE \
         WHEN EXISTS (SELECT 1 FROM diagrams \
         JOIN user_groups ON user_groups.team_id = diagrams.team_id \
         WHERE diagrams.id = $1 AND user_groups.id = $2) THEN 'in_team' \
         ELSE 'outsider' END",
    select_level: "SELECT level FROM diagram_group_grants WHERE diagram_id = $1 AND group_id = $2",
    upsert: "INSERT INTO diagram_group_grants (diagram_id, group_id, level) VALUES ($1, $2, $3) \
         ON CONFLICT (diagram_id, group_id) DO UPDATE SET level = excluded.level",
    delete: "DELETE FROM diagram_group_grants WHERE diagram_id = $1 AND group_id = $2 \
         RETURNING level",
};

/// The statements for this grantee, and the id they take as `$2`.
pub(super) fn grant_statements(grantee: Grantee<'_>) -> (GrantStatements, &str) {
    match grantee {
        Grantee::User(user_id) => (USER_GRANTS, user_id),
        Grantee::Group(group_id) => (GROUP_GRANTS, group_id),
    }
}

/// A standing read back from [`GrantStatements::select_standing`].
pub(super) fn grantee_standing(standing: &str) -> Result<GranteeStanding, AppError> {
    match standing {
        "in_team" => Ok(GranteeStanding::InTeam),
        "guest" => Ok(GranteeStanding::Guest),
        "outsider" => Ok(GranteeStanding::Outsider),
        _ => Err(AppError::internal("a standing is one of the three")),
    }
}

/// The name of the user group `$1`, for the audit log.
pub(super) const SELECT_GROUP_NAME: &str = "SELECT name FROM user_groups WHERE id = $1";

/// The team of the diagram `$1`, `NULL` for a personal one.
pub(super) const SELECT_DIAGRAM_TEAM: &str = "SELECT team_id FROM diagrams WHERE id = $1";

/// The name of the user `$2`, whether they are a guest on the diagram `$1`, neither its owner nor in its
/// team, and the id of their photo.
pub(super) const SELECT_PERSON_ON_DIAGRAM: &str = "SELECT users.name, \
     NOT EXISTS (SELECT 1 FROM diagrams \
     LEFT JOIN team_members ON team_members.team_id = diagrams.team_id \
     AND team_members.user_id = users.id \
     WHERE diagrams.id = $1 \
     AND (diagrams.owner_user_id = users.id OR team_members.user_id IS NOT NULL)), \
     user_avatars.avatar_id \
     FROM users LEFT JOIN user_avatars ON user_avatars.user_id = users.id WHERE users.id = $2";

/// An [`AccessPersonRow`] for everybody the access list of the diagram `$1` names: its owner, the
/// owners and admins of its team, and whoever has a direct grant.
pub(super) const SELECT_ACCESS_PEOPLE: &str = "SELECT users.id, users.name, users.email, \
     diagrams.owner_user_id, team_members.role, diagram_user_grants.level, user_avatars.avatar_id \
     FROM (SELECT owner_user_id AS user_id FROM diagrams \
     WHERE id = $1 AND owner_user_id IS NOT NULL \
     UNION SELECT team_members.user_id FROM diagrams \
     JOIN team_members ON team_members.team_id = diagrams.team_id \
     WHERE diagrams.id = $1 AND team_members.role IN ('owner', 'admin') \
     UNION SELECT user_id FROM diagram_user_grants WHERE diagram_id = $1) AS listed_people \
     JOIN users ON users.id = listed_people.user_id \
     JOIN diagrams ON diagrams.id = $1 \
     LEFT JOIN team_members ON team_members.team_id = diagrams.team_id \
     AND team_members.user_id = users.id \
     LEFT JOIN diagram_user_grants ON diagram_user_grants.diagram_id = diagrams.id \
     AND diagram_user_grants.user_id = users.id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id";

/// An [`AccessGroupRow`] for each group with a grant on the diagram `$1`.
pub(super) const SELECT_ACCESS_GROUPS: &str = "SELECT user_groups.id, user_groups.name, \
     user_groups.is_everyone, diagram_group_grants.level FROM diagram_group_grants \
     JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
     WHERE diagram_group_grants.diagram_id = $1";

/// A group with a grant on the diagram `$1` and a person in it who has a direct grant too.
pub(super) const SELECT_ACCESS_GROUP_MEMBERS: &str = "SELECT user_group_members.group_id, \
     user_group_members.user_id FROM diagram_group_grants \
     JOIN user_group_members ON user_group_members.group_id = diagram_group_grants.group_id \
     JOIN diagram_user_grants ON diagram_user_grants.diagram_id = diagram_group_grants.diagram_id \
     AND diagram_user_grants.user_id = user_group_members.user_id \
     WHERE diagram_group_grants.diagram_id = $1";

/// A person's id, name and email, the owner of the personal diagram, and the person's role in the
/// diagram's team, the level of their direct grant and the id of their photo.
pub(super) type AccessPersonRow = (
    String,
    String,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
);

/// A group's id, name and whether it is Everyone, and the level of its grant.
pub(super) type AccessGroupRow = (String, String, bool, String);

/// A diagram's access from the rows of the statements above and its invitations.
pub(super) fn stored_access(
    team_id: Option<String>,
    person_rows: Vec<AccessPersonRow>,
    group_rows: Vec<AccessGroupRow>,
    group_member_rows: Vec<(String, String)>,
    invitations: Vec<Invitation>,
) -> Result<StoredAccess, AppError> {
    let mut members_by_group: HashMap<String, Vec<String>> = HashMap::new();
    for (group_id, user_id) in group_member_rows {
        members_by_group.entry(group_id).or_default().push(user_id);
    }
    let people = person_rows
        .into_iter()
        .map(
            |(user_id, name, email, owner_user_id, team_role, granted_level, avatar_id)| {
                Ok(StoredPerson {
                    is_owner: owner_user_id.as_ref() == Some(&user_id),
                    user_id,
                    name,
                    email,
                    team_role: team_role.as_deref().map(stored_role).transpose()?,
                    granted_level: granted_level.as_deref().map(stored_level).transpose()?,
                    avatar_id,
                })
            },
        )
        .collect::<Result<Vec<_>, AppError>>()?;
    let groups = group_rows
        .into_iter()
        .map(|(group_id, name, is_everyone, level)| {
            Ok(StoredGroupGrant {
                member_user_ids: members_by_group.remove(&group_id).unwrap_or_default(),
                group: GroupAccess {
                    group_id,
                    name,
                    is_everyone,
                    level: stored_level(&level)?,
                },
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;
    Ok(StoredAccess {
        team_id,
        people,
        groups,
        invitations,
    })
}

/// A level read back from its column.
pub(super) fn stored_level(level: &str) -> Result<AccessLevel, AppError> {
    AccessLevel::parse(level).ok_or_else(|| AppError::internal("a stored level is one of the four"))
}

/// Gives the new diagram `$1` of the team `$2` what each group gets by default (TM-05.4).
pub(super) const INSERT_DEFAULT_GRANTS: &str = "INSERT INTO diagram_group_grants (diagram_id, group_id, level) \
     SELECT $1, id, default_level FROM user_groups \
     WHERE team_id = $2 AND default_level IS NOT NULL";

/// Gives the creator `$2` of the new diagram `$1` of a team admin on it (TM-02.5).
pub(super) const INSERT_CREATOR_GRANT: &str =
    "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES ($1, $2, 'admin')";
