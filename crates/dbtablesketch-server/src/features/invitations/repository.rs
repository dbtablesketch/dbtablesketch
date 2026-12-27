//! The port invitations are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::invitation::{Invitation, InvitationEmailStatus};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::audit::event::AuditSource;
use crate::features::teams::repository::Team;
use crate::features::teams::role::{RoleCheck, TeamRole};

/// An invitation to store. Only the token's hash, never the token (TM-01.2). Not `Debug`, so the
/// hash stays out of every log line.
pub struct NewInvitation {
    /// A UUID v7.
    pub id: String,
    /// The invited email address, trimmed.
    pub email: String,
    /// Its link.
    pub link: NewInvitationLink,
}

/// The link of an invitation to store, a new one's or in place of an earlier link. Not `Debug`, as
/// [`NewInvitation`].
pub struct NewInvitationLink {
    /// The SHA-256 of the link's token, as lowercase hex.
    pub token_hash: String,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
    /// What becomes of its mail.
    pub email_status: InvitationEmailStatus,
}

/// Where the invited person is once they accepted.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum AcceptedInvitation {
    /// In this team, as they see it.
    Team(Team),
    /// On this diagram.
    Diagram(AcceptedDiagram),
}

/// An invitation that was just used up.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UsedInvitation {
    /// Where the invited person is now.
    pub accepted: AcceptedInvitation,
    /// The person who made the invitation.
    pub inviter_user_id: String,
}

/// The diagram an accepted invitation opens.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AcceptedDiagram {
    /// The diagram's id.
    pub id: String,
    /// The diagram's name.
    pub name: String,
    /// The level the person really has on it now, which can be higher than the invitation's.
    pub level: AccessLevel,
}

/// Where invitations are stored. A write judges who asks in its own transaction, with the team or
/// the diagram locked, as the other writes there do.
#[async_trait]
pub trait InvitationRepository: Send + Sync {
    /// Stores an invitation to a team by the person asking, in place of the team's earlier one for the same
    /// email, compared without case, and answers it as it is stored. Refused as [`RoleCheck::judge`]
    /// does.
    async fn invite_to_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        role: TeamRole,
        new_invitation: NewInvitation,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError>;

    /// The same to a diagram, in place of the diagram's earlier one for the email. Refused as
    /// [`LevelCheck::judge`] does.
    async fn invite_to_diagram(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        level: AccessLevel,
        new_invitation: NewInvitation,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError>;

    /// The team's invitations, in no order, also those that do not work any more. Whoever asks was
    /// checked before. A diagram's are in `GrantRepository::read_access`.
    async fn list_team_invitations(&self, team_id: &str) -> Result<Vec<Invitation>, AppError>;

    /// Deletes one of the team's invitations; one that is already gone is no error. Refused as
    /// [`RoleCheck::judge`] does.
    async fn revoke_from_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        invitation_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// The same for one of the diagram's. Refused as [`LevelCheck::judge`] does.
    async fn revoke_from_diagram(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        invitation_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// The same to the instance (SV-10.2), in place of the instance's earlier one for the email. It and
    /// revoking one are refused as [`crate::features::users::admin_count::judge_asking_admin`] does.
    async fn invite_to_instance(
        &self,
        admin_user_id: &str,
        new_invitation: NewInvitation,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError>;

    /// The invitations to the instance, as [`InvitationRepository::list_team_invitations`] answers a
    /// team's.
    async fn list_instance_invitations(&self) -> Result<Vec<Invitation>, AppError>;

    /// Deletes one of the instance's invitations; one that is already gone is no error, and neither
    /// is the id of a team's or a diagram's, which stays.
    async fn revoke_from_instance(
        &self,
        admin_user_id: &str,
        invitation_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Gives one of the team's invitations a new link in place of its old one and makes the person
    /// asking its maker, which is in the log as inviting is (TM-09.4). Refused as
    /// [`RoleCheck::judge`] does, then with `invitation_not_found` when there is none.
    async fn renew_link_of_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        invitation_id: &str,
        new_link: NewInvitationLink,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError>;

    /// The same for one of the diagram's. Refused first as [`LevelCheck::judge`] does.
    async fn renew_link_of_diagram(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        invitation_id: &str,
        new_link: NewInvitationLink,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError>;

    /// The same for one of the instance's. Refused first as
    /// [`InvitationRepository::invite_to_instance`] is.
    async fn renew_link_of_instance(
        &self,
        admin_user_id: &str,
        invitation_id: &str,
        new_link: NewInvitationLink,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError>;

    /// Stores what became of the mail with the link that has this token hash. A link that is gone
    /// is no error.
    async fn store_email_status(
        &self,
        token_hash: &str,
        email_status: InvitationEmailStatus,
    ) -> Result<(), AppError>;

    /// Stores that no mail that waited was sent. For the start of the server, whose queue is empty.
    async fn give_up_waiting_emails(&self) -> Result<(), AppError>;

    /// The invitation of any kind with this token hash, whether or not it still works.
    async fn find_invitation(&self, token_hash: &str) -> Result<Option<Invitation>, AppError>;

    /// Uses the invitation up and gives the person what it is for, in one transaction. A team's
    /// makes them a member with its role; somebody who is in the team already keeps the role they
    /// have. A diagram's gives them a direct grant at its level, in the team or outside it: a lower
    /// grant they have is raised, any other stays, and the owner of a personal diagram gets none.
    /// Refused with `invitation_not_found` unless [`Invitation::is_open`], and for one to the instance,
    /// which only making an account uses up, then with
    /// `invitation_email_mismatch` when the person's email is another one, compared as sign-up does
    /// (AC-01.3); neither changes anything. Of two requests at once, one finds it gone (TM-01.6).
    /// Whoever comes into a team by it is in the team's log, and so is whoever gets a level on a
    /// team's diagram by it.
    async fn accept(
        &self,
        token_hash: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<UsedInvitation, AppError>;
}
