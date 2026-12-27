//! The port the instance's accounts are listed and changed through.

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
}
