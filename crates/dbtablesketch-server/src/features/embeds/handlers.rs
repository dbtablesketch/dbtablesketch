//! The endpoints of private embeds: parse, call the service, answer.

use axum::Json;
use axum::extract::rejection::PathRejection;
use axum::extract::{Path, State};
use axum::http::header::CACHE_CONTROL;
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use super::dto::EmbedTokenBody;
use super::embed_token::EmbedToken;
use super::service::EmbedService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;
use crate::features::entity_tag::{answer_unless_held, revision_entity_tag};
use crate::features::sharing::dto::SharedDiagramBody;

/// `POST /api/diagrams/{diagram_id}/embed-tokens` (SH-05.4), without a body: 201 with `token` and
/// `expires_at`; 401 `unauthenticated`, 404 `not_found`.
pub async fn create_embed_token(
    State(embed_service): State<EmbedService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Response, AppError> {
    let issued = embed_service
        .issue_token(&current_user, &diagram_id)
        .await?;
    let cache_control = HeaderValue::from_static("no-store");
    Ok((
        StatusCode::CREATED,
        [(CACHE_CONTROL, cache_control)],
        Json(EmbedTokenBody::from_issued(issued)?),
    )
        .into_response())
}

/// `GET /api/embedded-diagrams/{diagram_id}` with `Authorization: Bearer <token>` (SH-05.5): what
/// `GET /api/shared/{share_id}` answers, 200 or 304; 401 `unauthenticated` without a working token,
/// 404 `not_found` for any diagram the token does not read. It never looks for a session cookie. No
/// cache that several people share keeps the answer.
pub async fn read_embedded_diagram(
    State(embed_service): State<EmbedService>,
    diagram_id: Result<Path<String>, PathRejection>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let diagram_id = diagram_id.ok().map(|Path(diagram_id)| diagram_id);
    let diagram = embed_service
        .read_embedded_diagram(EmbedToken::from_headers(&headers), diagram_id.as_deref())
        .await?;
    let entity_tag = revision_entity_tag(diagram.revision);
    let mut response = answer_unless_held(&headers, &entity_tag, || {
        Ok(Json(SharedDiagramBody::from_shared(diagram)?))
    })?;
    response
        .headers_mut()
        .insert(CACHE_CONTROL, HeaderValue::from_static("private, no-cache"));
    Ok(response)
}
