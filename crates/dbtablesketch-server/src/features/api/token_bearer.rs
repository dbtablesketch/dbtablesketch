//! The person a request to `/v1` acts for, and the check in front of every route there (AP-01.3,
//! AP-01.4). It knows no cookie, as `CurrentUser` knows no token.

use axum::extract::{FromRequestParts, Request, State};
use axum::http::request::Parts;
use axum::middleware::Next;
use axum::response::Response;

use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::api_tokens::service::ApiTokenService;
use crate::features::bearer::bearer_text;

/// Whom the token of the request acts for and where: the only way a handler of `/v1` gets a person.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TokenBearer {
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
    /// The scope the route's row needs.
    pub needed_scope: ApiTokenScope,
}

/// A layer on one route: 401 without a working token and 403 with too low a scope, before anything of
/// the request but its header is read. It leaves the [`TokenBearer`] for the handler.
pub async fn require_token(
    State(token_check): State<TokenCheck>,
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    let token_text = bearer_text(request.headers()).ok_or(AppError::MissingApiToken)?;
    let found = token_check.api_tokens.authenticate(&token_text).await?;
    let needed_scope = token_check.needed_scope;
    if found.token.scope < needed_scope {
        return Err(AppError::InsufficientScope { needed_scope });
    }
    request.extensions_mut().insert(TokenBearer {
        person: found.person,
        team_id: found.token.team_id,
    });
    Ok(next.run(request).await)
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
