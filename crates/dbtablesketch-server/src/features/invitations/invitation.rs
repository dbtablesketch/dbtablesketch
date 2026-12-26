//! An invitation to a team and the rule that says whether it still works (TM-01.6). The rule is
//! pure, and accepting judges it in its own transaction.

use time::{Duration, OffsetDateTime};

use crate::error::AppError;
use crate::features::teams::role::TeamRole;

/// How long an invitation works (decision D24).
pub const INVITATION_LIFETIME: Duration = Duration::days(7);

/// The lowest role that may invite and revoke (row B5 of the rights matrix).
pub const INVITING_ROLE: TeamRole = TeamRole::Admin;

/// What a role nobody can be invited with answers.
const INVITED_ROLE_MESSAGE: &str = "Invite somebody as member or admin.";

/// A stored invitation to a team, with what decides whether it still works.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TeamInvitation {
    /// A UUID v7.
    pub id: String,
    /// The team's id.
    pub team_id: String,
    /// The team's name.
    pub team_name: String,
    /// The invited email address.
    pub email: String,
    /// The role the invitation gives.
    pub role: TeamRole,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
    /// The name of the person who made it.
    pub inviter_name: String,
    /// The role that person has in the team now.
    pub inviter_role: TeamRole,
    /// Whether that person's account is suspended.
    pub is_inviter_suspended: bool,
}

impl TeamInvitation {
    /// Whether the invitation works at `now`: it has not expired, and the person who made it could
    /// still make it.
    pub fn is_open(&self, now: OffsetDateTime) -> bool {
        now < self.expires_at && self.inviter_role >= INVITING_ROLE && !self.is_inviter_suspended
    }
}

/// The role a request invites with: member or admin, otherwise 422 `invalid_role`. An owner is made
/// by another owner once the person is in the team (row B6).
pub fn invited_role(text: &str) -> Result<TeamRole, AppError> {
    TeamRole::parse(text)
        .filter(|role| *role != TeamRole::Owner)
        .ok_or(AppError::InvalidRole {
            message: INVITED_ROLE_MESSAGE,
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXPIRES_AT: OffsetDateTime = OffsetDateTime::UNIX_EPOCH;

    fn invitation_by(inviter_role: TeamRole, is_inviter_suspended: bool) -> TeamInvitation {
        TeamInvitation {
            id: "invitation".to_owned(),
            team_id: "team".to_owned(),
            team_name: "Shop".to_owned(),
            email: "new@example.com".to_owned(),
            role: TeamRole::Member,
            expires_at: EXPIRES_AT,
            inviter_name: "Ada Lovelace".to_owned(),
            inviter_role,
            is_inviter_suspended,
        }
    }

    // AC: TM-01.6
    #[test]
    fn tm_01_6_an_invitation_works_until_it_expires() {
        let invitation = invitation_by(TeamRole::Admin, false);
        assert!(invitation.is_open(EXPIRES_AT - Duration::nanoseconds(1)));
        assert!(!invitation.is_open(EXPIRES_AT));
    }

    // AC: TM-01.6
    #[test]
    fn tm_01_6_an_invitation_works_while_its_maker_could_make_it() {
        let earlier = EXPIRES_AT - Duration::days(1);
        for (inviter_role, is_suspended, is_open) in [
            (TeamRole::Owner, false, true),
            (TeamRole::Admin, false, true),
            (TeamRole::Member, false, false),
            (TeamRole::Owner, true, false),
        ] {
            assert_eq!(
                invitation_by(inviter_role, is_suspended).is_open(earlier),
                is_open,
                "{inviter_role:?}, suspended: {is_suspended}"
            );
        }
    }

    // AC: TM-01.2
    #[test]
    fn tm_01_2_nobody_is_invited_as_an_owner() {
        assert_eq!(invited_role("member").ok(), Some(TeamRole::Member));
        assert_eq!(invited_role("admin").ok(), Some(TeamRole::Admin));
        for text in ["owner", "Admin", "guest", ""] {
            let refusal = invited_role(text).expect_err("no such role to invite with");
            assert_eq!(refusal.code(), "invalid_role", "{text:?}");
        }
    }
}
