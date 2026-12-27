//! The mail of an invitation (TM-09.3), and how the invitation learns what became of it (TM-09.4).

use std::sync::Arc;

use async_trait::async_trait;

use super::invitation::{Invitation, InvitationEmailStatus, InvitationTarget};
use super::repository::InvitationRepository;
use crate::features::email::mail_queue::{MailOutcome, MailOutcomeReceiver};
use crate::features::email::mail_sender::Mail;
use crate::features::email::mail_text::{
    DiagramInvitationMail, InstanceInvitationMail, TeamInvitationMail,
};

/// The mail to the invited address with this link. A diagram's does not name the diagram's team
/// (TM-06.3).
pub(super) fn invitation_mail(invitation: &Invitation, link: String) -> Mail {
    let address = invitation.email.clone();
    let inviter_name = invitation.inviter_name.clone();
    let expires_at = invitation.expires_at;
    match &invitation.target {
        InvitationTarget::Team {
            team_name, role, ..
        } => Mail::new(
            address,
            &TeamInvitationMail {
                inviter_name,
                team_name: team_name.clone(),
                role: *role,
                expires_at,
                link,
            },
        ),
        InvitationTarget::Diagram {
            diagram_name,
            level,
            ..
        } => Mail::new(
            address,
            &DiagramInvitationMail {
                inviter_name,
                diagram_name: diagram_name.clone(),
                level: *level,
                expires_at,
                link,
            },
        ),
        InvitationTarget::Instance { .. } => Mail::new(
            address,
            &InstanceInvitationMail {
                inviter_name,
                expires_at,
                link,
            },
        ),
    }
}

/// Stores what became of an invitation's mail. It knows the invitation by the hash of the mailed
/// link's token, so the mail of an older link says nothing about a newer one.
pub(super) struct InvitationMailOutcome {
    pub(super) invitations: Arc<dyn InvitationRepository>,
    pub(super) token_hash: String,
}

#[async_trait]
impl MailOutcomeReceiver for InvitationMailOutcome {
    async fn receive(&self, outcome: MailOutcome) {
        let email_status = match outcome {
            MailOutcome::Sent => InvitationEmailStatus::Sent,
            MailOutcome::NotSent => InvitationEmailStatus::NotSent,
        };
        let stored = self
            .invitations
            .store_email_status(&self.token_hash, email_status)
            .await;
        if let Err(error) = stored {
            tracing::warn!(%error, "what became of an invitation's mail could not be stored");
        }
    }
}
