//! The statements of the repository of API tokens, the same on both databases but for the locks. None
//! of them selects a hash.

use super::{read_time, stored_time};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::api_tokens::repository::{FoundApiToken, StoredApiToken, TeamApiToken};
use crate::features::audit::event::{AuditDetails, AuditEvent};
use crate::features::audit::kind::AuditKind;

/// The columns of an [`ApiTokenRow`].
macro_rules! api_token_columns {
    () => {
        "api_tokens.id, api_tokens.last_characters, api_tokens.name, api_tokens.user_id, \
         api_tokens.team_id, api_tokens.scope, api_tokens.created_at, api_tokens.expires_at, \
         api_tokens.last_used_at"
    };
}

/// Finds the membership of the person `$2` in the team `$1`.
pub(super) const SELECT_MEMBERSHIP: &str =
    "SELECT user_id FROM team_members WHERE team_id = $1 AND user_id = $2";

/// [`SELECT_MEMBERSHIP`] for PostgreSQL: the membership cannot end until the token is stored.
pub(super) const SELECT_MEMBERSHIP_LOCKING: &str =
    "SELECT user_id FROM team_members WHERE team_id = $1 AND user_id = $2 FOR KEY SHARE";

/// Finds the person `$1` unless they are suspended.
pub(super) const SELECT_ACTIVE_PERSON: &str =
    "SELECT id FROM users WHERE id = $1 AND suspended_at IS NULL";

/// [`SELECT_ACTIVE_PERSON`] for PostgreSQL: a suspension waits until the token is stored, and then
/// deletes it.
pub(super) const SELECT_ACTIVE_PERSON_LOCKING: &str =
    "SELECT id FROM users WHERE id = $1 AND suspended_at IS NULL FOR SHARE";

pub(super) const INSERT_TOKEN: &str = "INSERT INTO api_tokens \
     (id, token_hash, last_characters, name, user_id, team_id, scope, created_at, expires_at) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)";

/// The [`FoundApiTokenRow`] of the token hash `$1`, unless its person is suspended.
pub(super) const SELECT_TOKEN: &str = concat!(
    "SELECT ",
    api_token_columns!(),
    ", users.name AS person_name, users.email AS person_email, users.role AS person_role, \
     users.password_hash IS NOT NULL AS has_password, users.last_sign_in_at \
     FROM api_tokens JOIN users ON users.id = api_tokens.user_id \
     WHERE api_tokens.token_hash = $1 AND users.suspended_at IS NULL"
);

/// An [`ApiTokenRow`] for each token of the person `$1`.
pub(super) const SELECT_TOKENS_OF_PERSON: &str = concat!(
    "SELECT ",
    api_token_columns!(),
    " FROM api_tokens WHERE user_id = $1 ORDER BY created_at DESC, id DESC"
);

/// A [`TeamApiTokenRow`] for each token that opens the team `$1`.
pub(super) const SELECT_TOKENS_OF_TEAM: &str = concat!(
    "SELECT ",
    api_token_columns!(),
    ", users.name AS person_name FROM api_tokens JOIN users ON users.id = api_tokens.user_id \
     WHERE api_tokens.team_id = $1 ORDER BY api_tokens.created_at DESC, api_tokens.id DESC"
);

/// The team the token `$1` of the person `$2` opens, NULL for their own diagrams.
pub(super) const SELECT_TEAM_OF_OWN_TOKEN: &str =
    "SELECT team_id FROM api_tokens WHERE id = $1 AND user_id = $2";

/// Deletes the token `$1` of the person `$2` and answers its [`ApiTokenRow`].
pub(super) const DELETE_OWN_TOKEN: &str = concat!(
    "DELETE FROM api_tokens WHERE id = $1 AND user_id = $2 RETURNING ",
    api_token_columns!()
);

/// Deletes the token `$1` that opens the team `$2` and answers its [`ApiTokenRow`].
pub(super) const DELETE_TOKEN_OF_TEAM: &str = concat!(
    "DELETE FROM api_tokens WHERE id = $1 AND team_id = $2 RETURNING ",
    api_token_columns!()
);

/// Deletes every token of the person `$1`, as suspending them does (AP-01.6).
pub(super) const DELETE_TOKENS_OF_PERSON: &str = "DELETE FROM api_tokens WHERE user_id = $1";

/// Stores the time `$1` as the last use of the token `$2`.
pub(super) const NOTE_USE: &str = "UPDATE api_tokens SET last_used_at = $1 WHERE id = $2";

/// Deletes the tokens that had expired at the time `$1`.
pub(super) const DELETE_EXPIRED: &str = "DELETE FROM api_tokens WHERE expires_at <= $1";

/// [`DELETE_EXPIRED`] for PostgreSQL. It leaves out the rows another request holds, so the two never
/// wait for each other in a circle; the next clean-up takes them.
pub(super) const DELETE_EXPIRED_UNLOCKED: &str = "DELETE FROM api_tokens WHERE id IN \
     (SELECT id FROM api_tokens WHERE expires_at <= $1 FOR UPDATE SKIP LOCKED)";

/// What happened to a token.
#[derive(Clone, Copy)]
pub(super) enum ApiTokenChange {
    Created,
    Revoked,
}

/// The event of a token (AP-01.7), in the log of the team it opens or else in the instance's.
pub(super) fn event_of_api_token(
    token: &StoredApiToken,
    change: ApiTokenChange,
) -> Result<AuditEvent<'_>, AppError> {
    let expires_at = stored_time(token.expires_at)?;
    let details = AuditDetails::api_token(&token.user_id, &token.name, token.scope, expires_at);
    Ok(match &token.team_id {
        Some(team_id) => {
            let kind = match change {
                ApiTokenChange::Created => AuditKind::ApiTokenCreated,
                ApiTokenChange::Revoked => AuditKind::ApiTokenRevoked,
            };
            AuditEvent::of_team(kind, team_id, &token.id, details)
        }
        None => {
            let kind = match change {
                ApiTokenChange::Created => AuditKind::AccountApiTokenCreated,
                ApiTokenChange::Revoked => AuditKind::AccountApiTokenRevoked,
            };
            AuditEvent::of_instance(kind, &token.id, details)
        }
    })
}

/// A token without its hash.
#[derive(sqlx::FromRow)]
pub(super) struct ApiTokenRow {
    id: String,
    last_characters: String,
    name: String,
    user_id: String,
    team_id: Option<String>,
    scope: String,
    created_at: String,
    expires_at: String,
    last_used_at: Option<String>,
}

/// A token with the name of its person.
#[derive(sqlx::FromRow)]
pub(super) struct TeamApiTokenRow {
    #[sqlx(flatten)]
    token: ApiTokenRow,
    person_name: String,
}

/// A token with its person and how they sign in.
#[derive(sqlx::FromRow)]
pub(super) struct FoundApiTokenRow {
    #[sqlx(flatten)]
    token: ApiTokenRow,
    person_name: String,
    person_email: String,
    person_role: String,
    has_password: bool,
    last_sign_in_at: Option<String>,
}

impl ApiTokenRow {
    pub(super) fn into_token(self) -> Result<StoredApiToken, AppError> {
        Ok(StoredApiToken {
            id: self.id,
            last_characters: self.last_characters,
            name: self.name,
            user_id: self.user_id,
            team_id: self.team_id,
            scope: ApiTokenScope::parse(&self.scope)
                .ok_or_else(|| AppError::internal("a stored scope is one of the two"))?,
            created_at: read_time(&self.created_at)?,
            expires_at: read_time(&self.expires_at)?,
            last_used_at: self.last_used_at.as_deref().map(read_time).transpose()?,
        })
    }
}

impl TeamApiTokenRow {
    pub(super) fn into_token(self) -> Result<TeamApiToken, AppError> {
        Ok(TeamApiToken {
            token: self.token.into_token()?,
            person_name: self.person_name,
        })
    }
}

impl FoundApiTokenRow {
    pub(super) fn into_token(self) -> Result<FoundApiToken, AppError> {
        let token = self.token.into_token()?;
        Ok(FoundApiToken {
            person: User {
                id: token.user_id.clone(),
                name: self.person_name,
                email: self.person_email,
                role: self.person_role,
                avatar_id: None,
            },
            token,
            has_password: self.has_password,
            last_sign_in_at: self.last_sign_in_at.as_deref().map(read_time).transpose()?,
        })
    }
}
