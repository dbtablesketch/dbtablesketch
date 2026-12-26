//! The port grants on diagrams are stored behind.

use async_trait::async_trait;

use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};

/// Whom a grant on a diagram is for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Grantee<'a> {
    /// The person with this user id.
    User(&'a str),
    /// The user group with this id.
    Group(&'a str),
}

/// Where grants are stored. Both writes are refused as [`LevelCheck::judge`] does, in their own
/// transaction, and leave the diagram's `revision` and `updated_at` as they are.
#[async_trait]
pub trait GrantRepository: Send + Sync {
    /// Gives this level in place of the one the grantee had. Whoever is not in the diagram's team,
    /// or no group of it, answers [`AppError::NotInTeam`]: another person with an account, one
    /// without, and anybody on a personal diagram alike. The team is locked before its members are
    /// read, so somebody who is removed at the same moment keeps no grant (TM-01.7).
    async fn set_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
    ) -> Result<(), AppError>;

    /// Takes the grant away; without one it changes nothing.
    async fn remove_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
    ) -> Result<(), AppError>;
}
