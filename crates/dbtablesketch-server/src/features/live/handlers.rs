//! The handshake of a live connection.

use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::{FromRef, Path, State, WebSocketUpgrade};
use axum::http::{HeaderMap, Uri};
use axum::response::Response;

use super::connection::LiveConnection;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::access::service::AccessService;
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::guards::comes_from_own_page;
use crate::state::AppState;

/// `GET /api/diagrams/{diagram_id}/live` (RT-04.1): 401 without a session, then 403 `cross_origin`
/// unless a page of this instance asks, then 404 without a level as for an unknown id, then 426 to a
/// request that is no WebSocket. From view on the connection opens.
pub async fn open_live_connection(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    uri: Uri,
    headers: HeaderMap,
    upgrade: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> Result<Response, AppError> {
    if !comes_from_own_page(&headers, &uri, state.public_url.as_deref()) {
        return Err(AppError::CrossOrigin);
    }
    let access = AccessService::from_ref(&state)
        .require_level(&current_user.user, &diagram_id, AccessLevel::View)
        .await?;
    let upgrade = upgrade.map_err(|_| AppError::UpgradeRequired)?;
    let connection = LiveConnection::new(&state, current_user, diagram_id, access);
    Ok(upgrade.on_upgrade(|socket| connection.run(socket)))
}
