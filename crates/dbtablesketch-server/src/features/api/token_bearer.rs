//! The person a request to `/v1` or `/mcp` acts for, and the check in front of every route there
//! (AP-01.3, AP-01.4, MC-05.1). It knows no cookie, as `CurrentUser` knows no token.

use std::borrow::Cow;

use axum::extract::{FromRequestParts, Request, State};
use axum::http::request::Parts;
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use super::request_limit::{RequestLimitService, with_count};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::api_tokens::repository::FoundApiToken;
use crate::features::api_tokens::service::ApiTokenService;
use crate::features::bearer::bearer_text;

/// Whom the token of the request acts for and where: the only way a handler of `/v1` or
/// a tool of `/mcp` gets a person.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TokenBearer {
    /// The token's id, which is no secret.
    pub token_id: String,
    /// What the token may do. A route of `/v1` has checked it already, a tool of `/mcp` has not.
    pub scope: ApiTokenScope,
    /// The person, whose rights each request reads anew.
    pub person: User,
    /// The team the token opens, `None` for the person's own diagrams.
    pub team_id: Option<String>,
}

/// What [`require_token`] checks on one route.
#[derive(Clone)]
pub struct TokenCheck {
    /// Finds the token.
    pub api_tokens: ApiTokenService,
    /// The scope the route's row needs, the lowest on `/mcp`, where each tool has its own.
    pub needed_scope: ApiTokenScope,
    /// Counts the request when the admin has set a limit.
    pub request_limit: RequestLimitService,
}

/// A layer on one route: 401 without a working token and 403 with too low a scope, before anything
/// of the request but its header is read. It leaves the [`TokenBearer`] for the handler. With the
/// admin's limit on it also counts the request, for the token when it works, wherever it comes
/// from, and else for the client address: above the limit it answers 429 and nothing behind it
/// runs, and every counted answer, whatever its status, says where the count stands (AP-10.4).
pub async fn require_token(
    State(token_check): State<TokenCheck>,
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    let counter = token_check.request_limit.counter_of(&request)?;
    let found = match find_token(&token_check.api_tokens, bearer_text(request.headers())).await {
        Ok(found) => found,
        // Nobody's request is to blame for it.
        Err(failure @ AppError::Internal(_)) => return Err(failure),
        Err(refusal) => {
            let count = counter.map(|counter| counter.count_for_address());
            return Ok(with_count(refusal.into_response(), count.transpose()?));
        }
    };
    let count = counter
        .map(|counter| counter.count_for_token(&found.token.id))
        .transpose()?;
    let needed_scope = token_check.needed_scope;
    if found.token.scope < needed_scope {
        let refusal = AppError::InsufficientScope { needed_scope };
        return Ok(with_count(refusal.into_response(), count));
    }
    request.extensions_mut().insert(TokenBearer {
        token_id: found.token.id,
        scope: found.token.scope,
        person: found.person,
        team_id: found.token.team_id,
    });
    Ok(with_count(next.run(request).await, count))
}

async fn find_token(
    api_tokens: &ApiTokenService,
    token_text: Option<Cow<'_, str>>,
) -> Result<FoundApiToken, AppError> {
    let token_text = token_text.ok_or(AppError::MissingApiToken)?;
    api_tokens.authenticate(&token_text).await
}

impl<RouterState: Send + Sync> FromRequestParts<RouterState> for TokenBearer {
    type Rejection = AppError;

    /// A route that lacks [`require_token`] has no bearer and answers nobody.
    async fn from_request_parts(parts: &mut Parts, _state: &RouterState) -> Result<Self, AppError> {
        parts
            .extensions
            .get::<Self>()
            .cloned()
            .ok_or_else(|| AppError::internal("a route of /v1 does not ask for a token"))
    }
}
