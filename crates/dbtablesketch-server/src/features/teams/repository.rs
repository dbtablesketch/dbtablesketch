//! The port teams and their members are stored behind.

use async_trait::async_trait;

use super::role::{RoleCheck, TeamRole};
use crate::error::AppError;
use crate::features::audit::event::AuditSource;

/// A team to store, with its first owner and its group Everyone (TM-01.1, TM-05.1).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewTeam {
    /// A UUID v7.
    pub id: String,
    /// The name, trimmed.
    pub name: String,
    /// The person who makes it.
    pub owner_user_id: String,
    /// The id of its group Everyone, a UUID v7.
    pub everyone_group_id: String,
}

/// A team as one of its members sees it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Team {
    /// The team's id.
    pub id: String,
    /// The team's name.
    pub name: String,
    /// The role of the person asking.
    pub role: TeamRole,
}

/// A person in a team.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TeamMember {
    /// The person's id.
    pub user_id: String,
    /// The person's name.
    pub name: String,
    /// The person's email address.
    pub email: String,
    /// The person's role in the team.
    pub role: TeamRole,
    /// Whether they are in it because of the sign-in provider (TM-10.4).
    pub is_from_provider: bool,
    /// The id of their photo, `None` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// A value of the provider's claim whose people a team takes (TM-10.1).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ClaimValue {
    /// The value, letter for letter as the provider writes it.
    pub value: String,
    /// The role they get, member or admin.
    pub role: TeamRole,
}

/// Where teams and their members are stored. A write judges who asks in its own transaction, with
/// the team locked, so two changes of one team's members never miss each other (TM-02.4). It takes who
/// causes it as an [`AuditSource`] and writes its event in the same transaction, unless what it stores
/// is there already (SV-12.1, SV-12.4).
#[async_trait]
pub trait TeamRepository: Send + Sync {
    /// Stores the team, its owner and its group Everyone, which gives edit on new diagrams, in one
    /// transaction.
    async fn create(&self, new_team: NewTeam) -> Result<(), AppError>;

    /// The teams the person is in, in no order.
    async fn list(&self, user_id: &str) -> Result<Vec<Team>, AppError>;

    /// The team when the person is in it; `None` otherwise, and for a team that does not exist.
    async fn find(&self, user_id: &str, team_id: &str) -> Result<Option<Team>, AppError>;

    /// Stores the team's new name and answers the role of the person asking; refused as
    /// [`RoleCheck::judge`] does.
    async fn rename(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        name: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<TeamRole, AppError>;

    /// Deletes the team with its diagrams and everything stored beside them, its folders, groups,
    /// grants and invitations, in one transaction (TM-01.8). Refused as [`RoleCheck::judge`] does,
    /// then as [`super::role::check_deletion_confirmation`] does.
    async fn delete(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        confirmation: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// The team's members, in no order. Whoever asks was checked before.
    async fn list_members(&self, team_id: &str) -> Result<Vec<TeamMember>, AppError>;

    /// Gives a member a role and answers the member as they are now, in the team by hand from
    /// then on. This and the two below are refused as [`super::role::MemberChangeCheck::judge`] does.
    async fn change_role(
        &self,
        user_id: &str,
        team_id: &str,
        member_user_id: &str,
        new_role: TeamRole,
        is_provider_in_charge: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<TeamMember, AppError>;

    /// Removes a member, and in the same transaction their direct grants on the team's diagrams,
    /// their places in its user groups and the invitations they made for the team or its diagrams
    /// or could still use to come back (TM-01.7). The diagrams they made stay.
    async fn remove_member(
        &self,
        user_id: &str,
        team_id: &str,
        member_user_id: &str,
        is_provider_in_charge: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Ends the person's own membership, with what [`TeamRepository::remove_member`] takes along.
    async fn leave(
        &self,
        user_id: &str,
        team_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// The values the team takes people of, in no order. Whoever asks was checked before.
    async fn list_claim_values(&self, team_id: &str) -> Result<Vec<ClaimValue>, AppError>;

    /// Has the team take people with this value from their next sign-in on, or with another role; refused
    /// as [`RoleCheck::judge`] does.
    async fn store_claim_value(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        claim_value: &ClaimValue,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Has the team take nobody for this value any more; `false` when it took none. Its people leave at
    /// their next sign-in (TM-10.6). Refused as [`RoleCheck::judge`] does.
    async fn delete_claim_value(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        value: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError>;
}
