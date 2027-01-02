//! An invitation to a team, to a diagram or to the instance and the rule that says whether it still
//! works (TM-01.6, TM-06.2, SV-10.2). The rule is pure, and accepting judges it in its own transaction.

use serde::Serialize;
use time::{Duration, OffsetDateTime};

use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::teams::role::TeamRole;
use crate::features::users::instance_role::InstanceRole;

/// How long an invitation works (decision D24).
pub const INVITATION_LIFETIME: Duration = Duration::days(7);

/// The lowest role that may invite to a team and revoke (row B5 of the rights matrix).
pub const INVITING_ROLE: TeamRole = TeamRole::Admin;

/// The lowest level that may invite to a diagram and revoke (row A4 of the rights matrix).
pub const INVITING_LEVEL: AccessLevel = AccessLevel::Admin;

/// The highest level a guest can have on a diagram (decision D24, Guests).
pub const HIGHEST_GUEST_LEVEL: AccessLevel = AccessLevel::Comment;

/// The role of an account made with an invitation to the instance (SV-10.2).
pub const INVITED_INSTANCE_ROLE: InstanceRole = InstanceRole::Member;

/// What a role nobody can be invited with answers.
const INVITED_ROLE_MESSAGE: &str = "Invite somebody as member or admin.";

/// What became of an invitation's mail (TM-09.4), as the database and the API write it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InvitationEmailStatus {
    /// It waits to be sent, perhaps for another try.
    Queued,
    /// The mail server took it.
    Sent,
    /// Nothing was sent: email is off, nobody asked for a mail, a limit was reached, or sending
    /// failed.
    NotSent,
}

impl InvitationEmailStatus {
    /// The status as the database writes it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Queued => "queued",
            Self::Sent => "sent",
            Self::NotSent => "not_sent",
        }
    }

    /// The status with this name.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Queued, Self::Sent, Self::NotSent]
            .into_iter()
            .find(|status| status.as_str() == text)
    }
}

/// A stored invitation, with what decides whether it still works.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Invitation {
    /// A UUID v7.
    pub id: String,
    /// The invited email address.
    pub email: String,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
    /// The person who made it.
    pub inviter_user_id: String,
    /// The name of the person who made it.
    pub inviter_name: String,
    /// Whether that person's account is suspended.
    pub is_inviter_suspended: bool,
    /// What became of its mail, `None` for one made before invitations were sent.
    pub email_status: Option<InvitationEmailStatus>,
    /// What it is to.
    pub target: InvitationTarget,
}

/// What an invitation is to, what it gives there, and what its maker is there now.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum InvitationTarget {
    /// A team, whose member the invited person becomes.
    Team {
        /// The team's id.
        team_id: String,
        /// The team's name.
        team_name: String,
        /// The role the invitation gives.
        role: TeamRole,
        /// The role its maker has in the team now, `None` when they are not in it any more.
        inviter_role: Option<TeamRole>,
    },
    /// A diagram, on which the invited person gets a direct grant.
    Diagram {
        /// The diagram's id.
        diagram_id: String,
        /// The diagram's name.
        diagram_name: String,
        /// The level the invitation gives.
        level: AccessLevel,
        /// The level its maker has on the diagram now.
        inviter_level: Option<AccessLevel>,
    },
    /// The instance, on which the invited person makes an account and gets nothing else.
    Instance {
        /// The role its maker has on the instance now.
        inviter_role: InstanceRole,
    },
}

/// What an invitation gives, as the API writes it: a field `role` or a field `level`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum InvitedRight {
    /// A role in a team.
    Role(TeamRole),
    /// A level on a diagram.
    Level(AccessLevel),
    /// A role on the instance.
    #[serde(rename = "role")]
    InstanceRole(InstanceRole),
}

impl InvitationTarget {
    /// What the invited person gets.
    pub fn right(&self) -> InvitedRight {
        match self {
            Self::Team { role, .. } => InvitedRight::Role(*role),
            Self::Diagram { level, .. } => InvitedRight::Level(*level),
            Self::Instance { .. } => InvitedRight::InstanceRole(INVITED_INSTANCE_ROLE),
        }
    }

    /// Whether it gives an account and nothing else.
    pub fn is_instance(&self) -> bool {
        matches!(self, Self::Instance { .. })
    }

    /// Whether the maker's role or level still allows inviting.
    fn could_be_made_now(&self) -> bool {
        match self {
            Self::Team { inviter_role, .. } => {
                inviter_role.is_some_and(|role| role >= INVITING_ROLE)
            }
            Self::Diagram { inviter_level, .. } => {
                inviter_level.is_some_and(|level| level >= INVITING_LEVEL)
            }
            Self::Instance { inviter_role } => *inviter_role == InstanceRole::Admin,
        }
    }
}

impl Invitation {
    /// Whether the invitation works at `now`: it has not expired, and the person who made it could
    /// still make it.
    pub fn is_open(&self, now: OffsetDateTime) -> bool {
        now < self.expires_at && !self.is_inviter_suspended && self.target.could_be_made_now()
    }
}

/// The invitations that work at `now`, by email.
pub fn pending_invitations(
    mut invitations: Vec<Invitation>,
    now: OffsetDateTime,
) -> Vec<Invitation> {
    invitations.retain(|invitation| invitation.is_open(now));
    invitations
        .sort_by_cached_key(|invitation| (invitation.email.to_lowercase(), invitation.id.clone()));
    invitations
}

/// The level a request invites with: view or comment, otherwise 422 `guest_level` for edit and
/// admin (TM-06.1) and 422 `invalid_level` for any other text.
pub fn invited_level(text: &str) -> Result<AccessLevel, AppError> {
    let level = AccessLevel::parse(text).ok_or(AppError::InvalidLevel)?;
    if level > HIGHEST_GUEST_LEVEL {
        return Err(AppError::GuestLevel);
    }
    Ok(level)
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

    fn invitation_to(target: InvitationTarget, is_inviter_suspended: bool) -> Invitation {
        Invitation {
            id: "invitation".to_owned(),
            email: "new@example.com".to_owned(),
            expires_at: EXPIRES_AT,
            inviter_user_id: "ada".to_owned(),
            inviter_name: "Ada Lovelace".to_owned(),
            is_inviter_suspended,
            email_status: None,
            target,
        }
    }

    fn to_team(inviter_role: Option<TeamRole>) -> InvitationTarget {
        InvitationTarget::Team {
            team_id: "team".to_owned(),
            team_name: "Shop".to_owned(),
            role: TeamRole::Member,
            inviter_role,
        }
    }

    fn to_diagram(inviter_level: Option<AccessLevel>) -> InvitationTarget {
        InvitationTarget::Diagram {
            diagram_id: "diagram".to_owned(),
            diagram_name: "Library".to_owned(),
            level: AccessLevel::View,
            inviter_level,
        }
    }

    fn to_instance(inviter_role: InstanceRole) -> InvitationTarget {
        InvitationTarget::Instance { inviter_role }
    }

    // AC: TM-01.6, SV-10.2
    #[test]
    fn tm_01_6_an_invitation_works_until_it_expires() {
        for target in [
            to_team(Some(TeamRole::Admin)),
            to_diagram(Some(AccessLevel::Admin)),
            to_instance(InstanceRole::Admin),
        ] {
            let invitation = invitation_to(target, false);
            assert!(invitation.is_open(EXPIRES_AT - Duration::nanoseconds(1)));
            assert!(!invitation.is_open(EXPIRES_AT));
        }
    }

    // AC: TM-01.6, SV-10.2
    #[test]
    fn tm_01_6_an_invitation_works_while_its_maker_could_make_it() {
        let earlier = EXPIRES_AT - Duration::days(1);
        for (target, is_open) in [
            (to_team(Some(TeamRole::Owner)), true),
            (to_team(Some(TeamRole::Admin)), true),
            (to_team(Some(TeamRole::Member)), false),
            (to_team(None), false),
            (to_diagram(Some(AccessLevel::Admin)), true),
            (to_diagram(Some(AccessLevel::Edit)), false),
            (to_diagram(None), false),
            (to_instance(InstanceRole::Admin), true),
            (to_instance(InstanceRole::Member), false),
        ] {
            let case = format!("{target:?}");
            assert_eq!(
                invitation_to(target.clone(), false).is_open(earlier),
                is_open,
                "{case}"
            );
            assert!(
                !invitation_to(target, true).is_open(earlier),
                "{case}, suspended"
            );
        }
    }

    // AC: TM-06.1
    #[test]
    fn tm_06_1_a_guest_is_invited_to_view_or_comment_only() {
        assert_eq!(invited_level("view").ok(), Some(AccessLevel::View));
        assert_eq!(invited_level("comment").ok(), Some(AccessLevel::Comment));
        for (text, code) in [
            ("edit", "guest_level"),
            ("admin", "guest_level"),
            ("View", "invalid_level"),
            ("", "invalid_level"),
        ] {
            let refusal = invited_level(text).expect_err("no such level to invite with");
            assert_eq!(refusal.code(), code, "{text:?}");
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
