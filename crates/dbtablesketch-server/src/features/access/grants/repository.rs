//! The port grants on diagrams are stored behind.

use async_trait::async_trait;

use super::access_list::StoredAccess;
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::audit::event::AuditSource;
use crate::features::audit::kind::AuditKind;
use crate::features::invitations::invitation::HIGHEST_GUEST_LEVEL;

/// The message somebody answers with who leaves a diagram that they are no guest on.
pub const NOT_A_GUEST_MESSAGE: &str = "Only a guest can leave a diagram.";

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

    /// Whether somebody who can open the diagram may leave it: only a guest, whose access is their
    /// own grant and nothing else (TM-06.4).
    pub fn check_leaving(self) -> Result<(), AppError> {
        match self {
            Self::Guest => Ok(()),
            Self::InTeam | Self::Outsider => Err(AppError::Forbidden {
                message: NOT_A_GUEST_MESSAGE,
            }),
        }
    }

    /// What it is to the team's log when an invitation gives this person a level on the diagram, or
    /// raises the one they had by a direct grant.
    pub fn accepting_kind(self, old_level: Option<AccessLevel>) -> AuditKind {
        match (self, old_level) {
            (_, Some(_)) => AuditKind::DiagramAccessChanged,
            (Self::Outsider, None) => AuditKind::DiagramGuestJoined,
            (Self::InTeam | Self::Guest, None) => AuditKind::DiagramAccessGiven,
        }
    }
}

/// Where grants are stored. Every write is refused as [`LevelCheck::judge`] does, in its own
/// transaction, and leaves the diagram's `revision` and `updated_at` as they are. A grant that really
/// changes on a team's diagram is in the team's log.
#[async_trait]
pub trait GrantRepository: Send + Sync {
    /// Everything the list of who has access is made of; `None` for a diagram that does not exist.
    async fn read_access(&self, diagram_id: &str) -> Result<Option<StoredAccess>, AppError>;

    /// Gives this level in place of the one the grantee had, which it answers, `None` for a first
    /// grant. Refused as [`GranteeStanding::check_level`] does. The team is locked before its members
    /// are read, so somebody who is removed at the same moment keeps no grant (TM-01.7).
    async fn set_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
        audit_source: AuditSource<'_>,
    ) -> Result<Option<AccessLevel>, AppError>;

    /// Takes the grant away; without one it changes nothing. With a guest's grant go the unused
    /// invitations to the diagram for their email, so a link they kept is no way back in. A member
    /// of the team keeps theirs.
    async fn remove_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Ends a guest's own access, with what [`GrantRepository::remove_grant`] takes from a guest.
    /// Without a level the diagram is missing; then it is refused as
    /// [`GranteeStanding::check_leaving`] does.
    async fn leave(
        &self,
        user_id: &str,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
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

    // AC: TM-06.4
    #[test]
    fn tm_06_4_only_a_guest_leaves_a_diagram() {
        assert!(GranteeStanding::Guest.check_leaving().is_ok());
        for standing in [GranteeStanding::InTeam, GranteeStanding::Outsider] {
            assert!(matches!(
                standing.check_leaving(),
                Err(AppError::Forbidden { .. })
            ));
        }
    }

    // AC: SV-12.1
    #[test]
    fn sv_12_1_an_accepted_invitation_makes_a_guest_only_of_an_outsider() {
        for (standing, old_level, kind) in [
            (
                GranteeStanding::Outsider,
                None,
                AuditKind::DiagramGuestJoined,
            ),
            (GranteeStanding::InTeam, None, AuditKind::DiagramAccessGiven),
            (
                GranteeStanding::InTeam,
                Some(AccessLevel::View),
                AuditKind::DiagramAccessChanged,
            ),
            (
                GranteeStanding::Guest,
                Some(AccessLevel::View),
                AuditKind::DiagramAccessChanged,
            ),
        ] {
            assert_eq!(standing.accepting_kind(old_level), kind, "{standing:?}");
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
