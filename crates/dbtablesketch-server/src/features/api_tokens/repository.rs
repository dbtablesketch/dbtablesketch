//! The port API tokens are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::api_token::ApiTokenScope;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::teams::role::RoleCheck;

/// The message a missing token answers with; another person's token answers the same.
pub const API_TOKEN_NOT_FOUND_MESSAGE: &str = "No token has this id.";

/// The 404 a missing token answers with.
pub fn api_token_not_found() -> AppError {
    AppError::NotFound {
        message: API_TOKEN_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// A token to store: its hash, never the token (AP-01.2). Not `Debug`, so the hash stays out of every
/// log line.
pub struct NewApiToken {
    /// A UUID v7.
    pub id: String,
    /// The SHA-256 of the token, as lowercase hex.
    pub token_hash: String,
    /// The last 4 characters of the token.
    pub last_characters: String,
    /// The name its owner gives it. Several tokens may have the same.
    pub name: String,
    /// The person it acts for.
    pub user_id: String,
    /// The team it opens, `None` for the person's own diagrams.
    pub team_id: Option<String>,
    /// What it may do.
    pub scope: ApiTokenScope,
    /// When it is made.
    pub created_at: OffsetDateTime,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
}

impl NewApiToken {
    /// The token as it is stored, never used so far.
    pub fn into_stored(self) -> StoredApiToken {
        StoredApiToken {
            id: self.id,
            last_characters: self.last_characters,
            name: self.name,
            user_id: self.user_id,
            team_id: self.team_id,
            scope: self.scope,
            created_at: self.created_at,
            expires_at: self.expires_at,
            last_used_at: None,
        }
    }
}

/// A stored token as its owner and its team's admins may see it: without its hash.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredApiToken {
    /// The token's id, which is no secret.
    pub id: String,
    /// The last 4 characters of the token.
    pub last_characters: String,
    /// Its name.
    pub name: String,
    /// The person it acts for.
    pub user_id: String,
    /// The team it opens, `None` for the person's own diagrams.
    pub team_id: Option<String>,
    /// What it may do.
    pub scope: ApiTokenScope,
    /// When it was made.
    pub created_at: OffsetDateTime,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
    /// When it was last used, `None` for never.
    pub last_used_at: Option<OffsetDateTime>,
}

/// A token of a team, with the name of the person it acts for.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TeamApiToken {
    /// The token.
    pub token: StoredApiToken,
    /// The person's name.
    pub person_name: String,
}

/// The token a request came with, and what decides whether it works now (AP-01.6).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FoundApiToken {
    /// The token, which may have expired.
    pub token: StoredApiToken,
    /// The person it acts for.
    pub person: User,
    /// Whether the person has a password.
    pub has_password: bool,
    /// When the person last signed in, `None` for never.
    pub last_sign_in_at: Option<OffsetDateTime>,
}

/// Where API tokens are stored. They end with their person, with a suspension, and for a team's with
/// the membership; nothing brings one back. Making and revoking one writes its event in the same
/// transaction, for a team's token into the team's log and for any other into the instance's (AP-01.7).
#[async_trait]
pub trait ApiTokenRepository: Send + Sync {
    /// Stores the token and answers it. The person is judged in the same transaction: outside the token's team it
    /// answers as a missing team, 404 `not_found`, and when they are suspended or gone 401
    /// `unauthenticated`.
    async fn store_api_token(
        &self,
        new_token: NewApiToken,
        audit_source: AuditSource<'_>,
    ) -> Result<StoredApiToken, AppError>;

    /// The token with this hash, an expired one too; `None` for an unknown one and while its person is
    /// suspended.
    async fn find_api_token(&self, token_hash: &str) -> Result<Option<FoundApiToken>, AppError>;

    /// Every token of the person, for their own diagrams and for teams, the newest first.
    async fn list_api_tokens_of_person(
        &self,
        user_id: &str,
    ) -> Result<Vec<StoredApiToken>, AppError>;

    /// Every token that opens the team, whoever made it, the newest first; refused as
    /// [`RoleCheck::judge`] does.
    async fn list_api_tokens_of_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
    ) -> Result<Vec<TeamApiToken>, AppError>;

    /// Deletes a token of the person, one for a team too, and answers what it was; another person's
    /// is a missing one, 404 `not_found`.
    async fn revoke_own_api_token(
        &self,
        user_id: &str,
        token_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<StoredApiToken, AppError>;

    /// Deletes a token that opens the team, whoever made it, and answers what it was; refused as
    /// [`RoleCheck::judge`] does, and 404 `not_found` for any other token.
    async fn revoke_api_token_of_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        token_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<StoredApiToken, AppError>;

    /// Stores when the token was used last. A token that is gone meanwhile stays gone.
    async fn note_api_token_use(
        &self,
        token_id: &str,
        used_at: OffsetDateTime,
    ) -> Result<(), AppError>;

    /// Deletes every token that expired at this time or before, and answers how many.
    async fn delete_api_tokens_expired_by(
        &self,
        expired_by: OffsetDateTime,
    ) -> Result<u64, AppError>;
}
