//! The port user groups are stored behind.

use async_trait::async_trait;

use super::user_group::{GroupChange, UserGroup};
use crate::error::AppError;
use crate::features::audit::event::AuditSource;
use crate::features::teams::role::RoleCheck;

/// A user group as the team's list has it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ListedUserGroup {
    /// The group.
    pub group: UserGroup,
    /// Who is in it: for Everyone, every member of the team.
    pub member_user_ids: Vec<String>,
    /// On how many diagrams the group has a grant (TM-05.6). The storage always tells it; `None`
    /// once it was taken out for somebody who may not know it.
    pub diagram_count: Option<i64>,
}

/// Where user groups are stored. Every write is refused as [`RoleCheck::judge`] does and holds the
/// team locked, so it never misses a change of the team's members or of another group. What it changes
/// it tells the team's log in the same transaction.
#[async_trait]
pub trait UserGroupRepository: Send + Sync {
    /// The team's groups, in no order. Whoever asks was checked before.
    async fn list_groups(&self, team_id: &str) -> Result<Vec<ListedUserGroup>, AppError>;

    /// Stores a new group without members, refused when its name is taken.
    async fn create_group(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        new_group: &UserGroup,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Changes a group and answers it as it is now, refused as [`GroupChange::apply`] does. The
    /// diagrams that are there keep their grants (TM-05.4).
    async fn change_group(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        change: GroupChange,
        audit_source: AuditSource<'_>,
    ) -> Result<UserGroup, AppError>;

    /// Deletes a group with its grants and its members' places in it. This and the two below refuse
    /// Everyone.
    async fn delete_group(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Puts a member of the team into a group; anybody else answers [`AppError::NotInTeam`].
    async fn add_group_member(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        member_user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Takes a person out of a group, also one who is not in it.
    async fn remove_group_member(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        member_user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;
}
