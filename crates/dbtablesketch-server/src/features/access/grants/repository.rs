//! The port grants on diagrams are stored behind.

use async_trait::async_trait;

use super::access_list::StoredAccess;
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::invitations::invitation::HIGHEST_GUEST_LEVEL;

/// Whom a grant on a diagram is for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Grantee<'a> {
    /// The person with this user id.
    User(&'a str),
    /// The user group with this id.
    Group(&'a str),
}

/// What a grantee is to a diagram before a grant is written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GranteeStanding {
    /// A member of the diagram's team, or a user group of it.
    InTeam,
    /// A person with a grant who is not in the team (decision D24, Guests).
    Guest,
    /// Anybody else, with an account or without.
    Outsider,
}

impl GranteeStanding {
    /// Whether the grantee may get this level by a grant: a guest never more than comment, 422
    /// `guest_level`, and an outsider none, 422 `not_in_team`, since only an invitation makes a
    /// guest.
    pub fn check_level(self, level: AccessLevel) -> Result<(), AppError> {
        match self {
            Self::InTeam => Ok(()),
            Self::Guest if level <= HIGHEST_GUEST_LEVEL => Ok(()),
            Self::Guest => Err(AppError::GuestLevel),
            Self::Outsider => Err(AppError::NotInTeam),
        }
    }
}

/// Where grants are stored. Both writes are refused as [`LevelCheck::judge`] does, in their own
/// transaction, and leave the diagram's `revision` and `updated_at` as they are.
#[async_trait]
pub trait GrantRepository: Send + Sync {
    /// Everything the list of who has access is made of; `None` for a diagram that does not exist.
    async fn read_access(&self, diagram_id: &str) -> Result<Option<StoredAccess>, AppError>;

    /// Gives this level in place of the one the grantee had, refused as
    /// [`GranteeStanding::check_level`] does. The team is locked before its members are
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

#[cfg(test)]
mod tests {
    use super::*;

    // AC: TM-06.5
    #[test]
    fn tm_06_5_a_guest_gets_view_or_comment_and_never_more() {
        for level in [AccessLevel::View, AccessLevel::Comment] {
            assert!(GranteeStanding::Guest.check_level(level).is_ok());
        }
        for level in [AccessLevel::Edit, AccessLevel::Admin] {
            assert!(matches!(
                GranteeStanding::Guest.check_level(level),
                Err(AppError::GuestLevel)
            ));
        }
    }

    // AC: TM-04.2
    #[test]
    fn tm_04_2_an_outsider_gets_no_level_and_the_team_every_one() {
        for level in [
            AccessLevel::View,
            AccessLevel::Comment,
            AccessLevel::Edit,
            AccessLevel::Admin,
        ] {
            assert!(GranteeStanding::InTeam.check_level(level).is_ok());
            assert!(matches!(
                GranteeStanding::Outsider.check_level(level),
                Err(AppError::NotInTeam)
            ));
        }
    }
}
