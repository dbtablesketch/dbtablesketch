//! Somebody accepted an invitation to a team or to a diagram (TM-01.3, TM-06.2).

use async_trait::async_trait;

use super::kind::{Notification, NotificationKind};
use super::mail_at_its_turn::NotificationFacts;
use crate::error::AppError;
use crate::features::email::mail_text::{
    InvitationAcceptedMail, JoinedPlace, MailKind, UnsubscribeLinks,
};
use crate::features::invitations::repository::AcceptedInvitation;

/// The kind.
pub static INVITATION_ACCEPTED: NotificationKind = NotificationKind {
    name: "invitation_accepted",
    is_on_by_default: true,
};

/// What the accepted invitation was to.
pub enum AcceptedPlace {
    /// The team with this id.
    Team(String),
    /// The diagram with this id.
    Diagram(String),
}

impl From<&AcceptedInvitation> for AcceptedPlace {
    fn from(accepted: &AcceptedInvitation) -> Self {
        match accepted {
            AcceptedInvitation::Team(team) => Self::Team(team.id.clone()),
            AcceptedInvitation::Diagram(diagram) => Self::Diagram(diagram.id.clone()),
        }
    }
}

/// An accepted invitation.
pub struct InvitationAccepted {
    /// The person who made the invitation.
    pub inviter_user_id: String,
    /// The person who accepted it.
    pub invited_user_id: String,
    /// What it was to.
    pub place: AcceptedPlace,
}

#[async_trait]
impl Notification for InvitationAccepted {
    fn kind(&self) -> &'static NotificationKind {
        &INVITATION_ACCEPTED
    }

    fn recipient_user_id(&self) -> &str {
        &self.inviter_user_id
    }

    fn actor_user_id(&self) -> &str {
        &self.invited_user_id
    }

    /// Nothing unless both of them are still there.
    async fn mail_text(
        &self,
        facts: &NotificationFacts,
        actor_name: String,
        unsubscribe_links: UnsubscribeLinks,
    ) -> Result<Option<Box<dyn MailKind>>, AppError> {
        let (joined_place, place_link) = match &self.place {
            AcceptedPlace::Team(team_id) => {
                let team_of_inviter = facts.find_team(&self.inviter_user_id, team_id).await?;
                let team_of_invited = facts.find_team(&self.invited_user_id, team_id).await?;
                let (Some(_), Some(team)) = (team_of_inviter, team_of_invited) else {
                    return Ok(None);
                };
                let joined_team = JoinedPlace::Team {
                    team_name: team.name,
                    role: team.role,
                };
                (joined_team, facts.team_link(team_id))
            }
            AcceptedPlace::Diagram(diagram_id) => {
                let inviter_level = facts.find_level(&self.inviter_user_id, diagram_id).await?;
                let invited_level = facts.find_level(&self.invited_user_id, diagram_id).await?;
                let diagram_name = facts.find_diagram_name(diagram_id).await?;
                let (Some(_), Some(level), Some(diagram_name)) =
                    (inviter_level, invited_level, diagram_name)
                else {
                    return Ok(None);
                };
                let joined_diagram = JoinedPlace::Diagram {
                    diagram_name,
                    level,
                };
                (joined_diagram, facts.diagram_link(diagram_id))
            }
        };
        Ok(Some(Box::new(InvitationAcceptedMail {
            actor_name,
            joined_place,
            place_link,
            unsubscribe_links,
        })))
    }
}
