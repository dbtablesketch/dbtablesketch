//! The handshake of a live connection.

use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::{FromRef, Path, State, WebSocketUpgrade};
use axum::http::{HeaderMap, Uri};
use axum::response::Response;

use super::connection::LiveConnection;
use super::service::LiveService;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::access::service::AccessService;
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::guards::comes_from_own_page;
use crate::state::AppState;

/// How much longer than the largest batch a message may be, for what stands around the operations: a
/// batch that is a little too large is still read, and refused by its id.
const ENVELOPE_BYTES: usize = 1024 * 1024;

/// `GET /api/diagrams/{diagram_id}/live` (RT-04.1): 401 without a session, then 403 `cross_origin`
/// unless a page of this instance asks, then 404 without a level as for an unknown id, then 426 to a
/// request that is no WebSocket, then 429 `too_many_connections` to a person with as many as one may
/// have (RT-04.10). From view on the connection opens.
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
    let place =
        LiveService::from_ref(&state).take_connection_place(&current_user.user.id, &diagram_id)?;
    let longest_message = state.max_diagram_bytes.saturating_add(ENVELOPE_BYTES);
    let upgrade = upgrade
        .max_message_size(longest_message)
        .max_frame_size(longest_message);
    let connection = LiveConnection::new(&state, current_user, diagram_id, access, place);
    Ok(upgrade.on_upgrade(|socket| connection.run(socket)))
}
