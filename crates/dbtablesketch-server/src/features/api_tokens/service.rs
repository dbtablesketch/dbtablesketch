//! Making, checking, listing and revoking API tokens (AP-01.1, AP-01.3, AP-01.7).

use std::borrow::Cow;
use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use serde_json::Value;
use time::Duration;

use super::api_token::{ApiToken, ApiTokenScope};
use super::repository::{
    ApiTokenRepository, FoundApiToken, NewApiToken, StoredApiToken, TeamApiToken,
};
use crate::error::{AppError, FieldError};
use crate::features::accounts::name_field_error;
use crate::features::accounts::person_check::PersonCheckService;
use crate::features::accounts::repository::User;
use crate::features::accounts::security_notices::SecurityNoticeService;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::auth::current_user::CurrentUser;
use crate::features::email::mail_text::AccountChange;
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::state::AppState;

/// After how many days a token may stop working. There is none that never does.
pub const API_TOKEN_LIFETIMES_IN_DAYS: [i64; 4] = [30, 90, 365, 730];

/// What somebody sends to make a token, its fields not judged yet: a value of another type is a wrong
/// value of its field. Not `Debug`, so the password never reaches a log line.
pub struct ApiTokenRequest {
    /// The name.
    pub name: Value,
    /// The team it opens, null for the person's own diagrams.
    pub team_id: Value,
    /// What it may do.
    pub scope: Value,
    /// After how many days it stops working.
    pub expires_in_days: Value,
    /// The person's password, `None` for an account without one (TM-08.9).
    pub current_password: Option<String>,
    /// Where the request came from, for the sign-in limit (AC-01.7) and the instance's log.
    pub client_address: IpAddr,
}

/// A token just made, the only time it is known.
pub struct IssuedApiToken {
    /// The token itself.
    pub token: ApiToken,
    /// What is stored of it.
    pub stored: StoredApiToken,
}

/// The fields of a request that keep their rules.
struct CheckedFields {
    name: String,
    team_id: Option<String>,
    scope: ApiTokenScope,
    lifetime: Duration,
}

/// Makes, checks and revokes tokens, with the ports it needs.
#[derive(Clone)]
pub struct ApiTokenService {
    api_tokens: Arc<dyn ApiTokenRepository>,
    person_check: PersonCheckService,
    security_notices: SecurityNoticeService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for ApiTokenService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            api_tokens: state.api_tokens.clone(),
            person_check: PersonCheckService::from_ref(state),
            security_notices: SecurityNoticeService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl ApiTokenService {
    /// Makes a token for the signed-in person (AP-01.1). In order: every field that breaks its rule at
    /// once (`invalid_fields`), so a typing mistake never counts as a wrong password; whether it is
    /// the account's person (`too_many_sign_ins`, `wrong_password`, `sign_in_again`); and a team they
    /// are not in, which answers as a missing one. None of them stores anything. The account then gets
    /// a notice (AC-06.7).
    pub async fn create(
        &self,
        current_user: &CurrentUser,
        request: ApiTokenRequest,
    ) -> Result<IssuedApiToken, AppError> {
        let user = &current_user.user;
        let fields = checked_fields(&request)?;
        let client_address = request.client_address;
        self.person_check
            .check(current_user, request.current_password, client_address)
            .await?;
        let now = self.clock.now();
        let token = ApiToken::generate()?;
        let new_token = NewApiToken {
            id: uuid_v7_at(now),
            token_hash: token.hash(),
            last_characters: token.last_characters().to_owned(),
            name: fields.name,
            user_id: user.id.clone(),
            team_id: fields.team_id,
            scope: fields.scope,
            created_at: now,
            expires_at: now + fields.lifetime,
        };
        let audit_source = AuditSource::by_user(&user.id, now).from_address(client_address);
        let stored = self
            .api_tokens
            .store_api_token(new_token, audit_source)
            .await?;
        self.security_notices
            .notify(user.email.clone(), AccountChange::ApiTokenCreated)
            .await;
        Ok(IssuedApiToken { token, stored })
    }

    /// The token this text is, with its person, when it works now. A malformed, unknown, revoked and
    /// expired one are all the same `invalid_token` (AP-01.3).
    pub async fn authenticate(&self, token_text: &str) -> Result<FoundApiToken, AppError> {
        let token = ApiToken::parse(token_text).ok_or(AppError::InvalidApiToken)?;
        let found = self
            .api_tokens
            .find_api_token(&token.hash())
            .await?
            .ok_or(AppError::InvalidApiToken)?;
        if found.token.expires_at <= self.clock.now() {
            return Err(AppError::InvalidApiToken);
        }
        Ok(found)
    }

    /// The person's own tokens, for their diagrams and for teams, the newest first.
    pub async fn list_own(&self, user: &User) -> Result<Vec<StoredApiToken>, AppError> {
        self.api_tokens.list_api_tokens_of_person(&user.id).await
    }

    /// Ends one of the person's own tokens; another person's is a missing one.
    pub async fn revoke_own(
        &self,
        user: &User,
        token_id: &str,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        let audit_source =
            AuditSource::by_user(&user.id, self.clock.now()).from_address(client_address);
        self.api_tokens
            .revoke_own_api_token(&user.id, token_id, audit_source)
            .await?;
        Ok(())
    }

    /// The tokens that open a team, for its owners and admins (row B5), the newest first.
    pub async fn list_of_team(
        &self,
        user: &User,
        team_id: &str,
    ) -> Result<Vec<TeamApiToken>, AppError> {
        self.api_tokens
            .list_api_tokens_of_team(RoleCheck::new(&user.id, TeamRole::Admin), team_id)
            .await
    }

    /// Ends a token that opens the team, whoever made it, for its owners and admins (row B5).
    pub async fn revoke_of_team(
        &self,
        user: &User,
        team_id: &str,
        token_id: &str,
    ) -> Result<(), AppError> {
        self.api_tokens
            .revoke_api_token_of_team(
                RoleCheck::new(&user.id, TeamRole::Admin),
                team_id,
                token_id,
                AuditSource::by_user(&user.id, self.clock.now()),
            )
            .await?;
        Ok(())
    }
}

/// The fields in the form they are stored in, or `invalid_fields` with each one that breaks its rule.
fn checked_fields(request: &ApiTokenRequest) -> Result<CheckedFields, AppError> {
    let name = request.name.as_str().unwrap_or_default().trim();
    let team_id = match &request.team_id {
        Value::Null => Some(None),
        Value::String(team_id) => Some(Some(team_id.clone())),
        _ => None,
    };
    let scope = request.scope.as_str().and_then(ApiTokenScope::parse);
    let lifetime_in_days = request
        .expires_in_days
        .as_i64()
        .filter(|days| API_TOKEN_LIFETIMES_IN_DAYS.contains(days));
    if let (None, Some(team_id), Some(scope), Some(days)) =
        (name_field_error(name), &team_id, scope, lifetime_in_days)
    {
        return Ok(CheckedFields {
            name: name.to_owned(),
            team_id: team_id.clone(),
            scope,
            lifetime: Duration::days(days),
        });
    }
    let field_error = |field, code, message| FieldError {
        field: Cow::Borrowed(field),
        code,
        message,
    };
    let field_errors = [
        name_field_error(name),
        team_id.is_none().then(|| {
            field_error(
                "team_id",
                "team_id_invalid",
                "Choose a team, or null for your own diagrams.",
            )
        }),
        scope
            .is_none()
            .then(|| field_error("scope", "scope_invalid", "Choose read or read_write.")),
        lifetime_in_days.is_none().then(|| {
            field_error(
                "expires_in_days",
                "expiry_invalid",
                "Choose 30, 90, 365 or 730 days.",
            )
        }),
    ];
    Err(AppError::InvalidFields(
        field_errors.into_iter().flatten().collect(),
    ))
}
