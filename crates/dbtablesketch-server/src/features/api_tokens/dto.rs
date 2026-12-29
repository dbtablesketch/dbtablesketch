//! The wire shapes of API tokens. Only [`IssuedApiTokenBody`] has a token (AP-01.2).

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::repository::{StoredApiToken, TeamApiToken};
use super::service::IssuedApiToken;
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// `POST /api/account/tokens`'s body (AP-01.1). The four fields have to be there; what is in them is
/// judged by the service, so a value of another type is answered with its field too. Not `Debug`, so the
/// password never reaches a log line.
#[derive(Deserialize)]
pub struct CreateApiTokenRequest {
    /// 1 to 100 characters.
    pub name: Value,
    /// A team's id, null for the person's own diagrams.
    pub team_id: Value,
    /// `read` or `read_write`.
    pub scope: Value,
    /// 30, 90, 365 or 730.
    pub expires_in_days: Value,
    /// The person's password, left out by an account without one.
    pub current_password: Option<String>,
}

/// A token as its person sees it.
#[derive(Debug, Serialize)]
pub struct ApiTokenBody {
    /// The token's id, to revoke it with.
    pub id: String,
    /// Its name.
    pub name: String,
    /// The team it opens, null for the person's own diagrams.
    pub team_id: Option<String>,
    /// `read` or `read_write`.
    pub scope: &'static str,
    /// The last 4 characters of the token.
    pub last_characters: String,
    /// When it was made, as RFC 3339 text like the other times.
    pub created_at: String,
    /// When it stops working. An expired one is listed too.
    pub expires_at: String,
    /// When it was last used, null for never.
    pub last_used_at: Option<String>,
}

impl ApiTokenBody {
    /// The body of a stored token.
    pub fn from_stored(token: StoredApiToken) -> Result<Self, AppError> {
        Ok(Self {
            id: token.id,
            name: token.name,
            team_id: token.team_id,
            scope: token.scope.as_str(),
            last_characters: token.last_characters,
            created_at: wire_time(token.created_at)?,
            expires_at: wire_time(token.expires_at)?,
            last_used_at: token.last_used_at.map(wire_time).transpose()?,
        })
    }
}

/// The 201 of `POST /api/account/tokens`, the one answer with a token. Not `Debug`, so the token never
/// reaches a log line by accident.
#[derive(Serialize)]
pub struct IssuedApiTokenBody {
    /// The token, for `Authorization: Bearer`.
    pub token: String,
    /// What the list shows of it.
    #[serde(flatten)]
    pub stored: ApiTokenBody,
}

impl IssuedApiTokenBody {
    /// The answer for a token just made.
    pub fn from_issued(issued: IssuedApiToken) -> Result<Self, AppError> {
        Ok(Self {
            token: issued.token.as_str().to_owned(),
            stored: ApiTokenBody::from_stored(issued.stored)?,
        })
    }
}

/// The person a token acts for.
#[derive(Debug, Serialize)]
pub struct ApiTokenPersonBody {
    /// The person's id.
    pub id: String,
    /// Their name.
    pub name: String,
}

/// A token as the owners and admins of the team it opens see it.
#[derive(Debug, Serialize)]
pub struct TeamApiTokenBody {
    /// The person it acts for.
    pub person: ApiTokenPersonBody,
    /// The token.
    #[serde(flatten)]
    pub token: ApiTokenBody,
}

impl TeamApiTokenBody {
    /// The body of a token of a team.
    pub fn from_team_token(team_token: TeamApiToken) -> Result<Self, AppError> {
        Ok(Self {
            person: ApiTokenPersonBody {
                id: team_token.token.user_id.clone(),
                name: team_token.person_name,
            },
            token: ApiTokenBody::from_stored(team_token.token)?,
        })
    }
}
