//! The port the instance's accounts are listed and changed through.

use std::collections::BTreeMap;

use async_trait::async_trait;
use time::OffsetDateTime;

use super::instance_role::InstanceRole;
use crate::error::AppError;
use crate::features::audit::event::AuditSource;

/// An account as the instance admin sees it (SV-10.1): nothing of the person's diagrams and teams, and
/// no password hash.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ListedUser {
    /// A UUID v7.
    pub id: String,
    /// The name, empty for an account from before names were asked for.
    pub name: String,
    /// The email address.
    pub email: String,
    /// `admin` or `member`.
    pub role: String,
    /// Whether the account is suspended.
    pub is_suspended: bool,
    /// When the account was made.
    pub created_at: OffsetDateTime,
    /// When its last session started, `None` for one that never had any since this is stored.
    pub last_sign_in_at: Option<OffsetDateTime>,
    /// The id of their photo, `None` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// What deleting an account would do (SV-10.5): how much goes, and only the teams that need a new
/// owner by name.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DeletionOutlook {
    /// How many diagrams outside a team go with the account.
    pub personal_diagram_count: i64,
    /// How many teams go too, since nobody else is in them.
    pub deleted_team_count: usize,
    /// The teams that would have no owner, in no order.
    pub ownerless_teams: Vec<OwnerlessTeam>,
}

/// A team that needs a new owner before the account can go.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OwnerlessTeam {
    /// The team's id.
    pub id: String,
    /// The team's name.
    pub name: String,
    /// Everybody else in it, one of whom can become the owner, in no order.
    pub other_members: Vec<OtherMember>,
}

/// A member of a team as the instance admin sees them there: no email and no role.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OtherMember {
    /// The person's id.
    pub id: String,
    /// The person's name.
    pub name: String,
}

/// What the instance admin says when they delete somebody's account.
#[derive(Clone, Copy, Debug)]
pub struct DeletionByAdmin<'a> {
    /// The admin's id.
    pub admin_user_id: &'a str,
    /// The email of the account, typed out.
    pub confirmation: &'a str,
    /// The new owner's id by the id of the team.
    pub new_owners: &'a BTreeMap<String, String>,
}

/// Where the instance's accounts are listed and changed. A change is judged in its own transaction as
/// [`super::admin_count::judge_account_change`] does, one change of any account after the other, and
/// writes its event there (SV-12.4). One to what is there already changes nothing and writes none.
#[async_trait]
pub trait InstanceUserRepository: Send + Sync {
    /// Every account, in no order.
    async fn list_users(&self) -> Result<Vec<ListedUser>, AppError>;

    /// Suspends an account and ends its sessions, or lets the person sign in again (SV-10.3).
    async fn set_suspended(
        &self,
        admin_user_id: &str,
        user_id: &str,
        is_suspended: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Gives an account a role on the instance (SV-10.4).
    async fn set_role(
        &self,
        admin_user_id: &str,
        user_id: &str,
        role: InstanceRole,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Deletes the photo of an account (AC-07.7).
    async fn remove_avatar(
        &self,
        admin_user_id: &str,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// What deleting the account would do now, `None` when there is none.
    async fn read_deletion_outlook(
        &self,
        user_id: &str,
    ) -> Result<Option<DeletionOutlook>, AppError>;

    /// Deletes an account as `UserRepository::delete_account` does, with the new owners made first
    /// (SV-10.5), and the invitations to the instance for its email, so that a link the person kept is
    /// no way back in: all in one transaction or nothing. After who asks it judges the confirmation
    /// (`confirmation_mismatch`), then the teams as
    /// [`crate::features::teams::account_deletion::judge_account_deletion`] does.
    async fn delete_user(
        &self,
        user_id: &str,
        deletion: DeletionByAdmin<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;
}
