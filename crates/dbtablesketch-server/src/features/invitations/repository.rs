//! The port invitations are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::invitation::TeamInvitation;
use crate::error::AppError;
use crate::features::teams::repository::Team;
use crate::features::teams::role::{RoleCheck, TeamRole};

/// An invitation to store. Only the token's hash, never the token (TM-01.2). Not `Debug`, so the
/// hash stays out of every log line.
pub struct NewTeamInvitation {
    /// A UUID v7.
    pub id: String,
    /// The SHA-256 of the link's token, as lowercase hex.
    pub token_hash: String,
    /// The invited email address, trimmed.
    pub email: String,
    /// The role it gives.
    pub role: TeamRole,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
}

/// Where invitations are stored. A write judges who asks in its own transaction, with the team
/// locked, as `TeamRepository`'s do.
#[async_trait]
pub trait InvitationRepository: Send + Sync {
    /// Stores an invitation by the person asking, in place of the team's earlier one for the same
    /// email, compared without case. Refused as [`RoleCheck::judge`] does.
    async fn invite(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        new_invitation: NewTeamInvitation,
    ) -> Result<(), AppError>;

    /// The team's invitations whose makers are in it, in no order, also those that do not work any
    /// more. Whoever asks was checked before.
    async fn list_invitations(&self, team_id: &str) -> Result<Vec<TeamInvitation>, AppError>;

    /// Deletes one of the team's invitations; one that is already gone is no error. Refused as
    /// [`RoleCheck::judge`] does.
    async fn revoke(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        invitation_id: &str,
    ) -> Result<(), AppError>;

    /// The invitation to a team with this token hash, whether or not it still works.
    async fn find_invitation(&self, token_hash: &str) -> Result<Option<TeamInvitation>, AppError>;

    /// Uses the invitation up and makes the person a member with its role, in one transaction, and
    /// answers the team as they see it. Somebody who is in the team already keeps the role they
    /// have. Refused with `invitation_not_found` unless [`TeamInvitation::is_open`], then with
    /// `invitation_email_mismatch` when the person's email is another one, compared as sign-up does
    /// (AC-01.3); neither changes anything. Of two requests at once, one finds it gone (TM-01.6).
    async fn accept(
        &self,
        token_hash: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<Team, AppError>;
}
