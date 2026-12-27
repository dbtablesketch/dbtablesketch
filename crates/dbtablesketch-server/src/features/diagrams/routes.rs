//! The diagram endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::http::Method;
use axum::routing::get;

use super::handlers::{
    add_favorite, create_diagram, delete_diagram, list_diagrams, move_diagram, read_diagram,
    read_move_outlook, read_thumbnail, remove_favorite, save_diagram, upload_thumbnail,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The largest document the diagram endpoints take unless `DBTABLESKETCH_MAX_DIAGRAM_BYTES` says
/// otherwise: 64 MiB (SV-05.8). A 2,000-table diagram with groups, notes, enums and badges is
/// about 3.6 MB, so this is a safety bound well above the largest supported diagram, not a
/// feature limit. It replaces server-storage's fixed 32 MiB (its decision D8; decision D4 of the
/// instance-settings-and-accounts plan).
pub const DEFAULT_MAX_DIAGRAM_BYTES: usize = 64 * 1024 * 1024;

/// The largest thumbnail the upload takes: 256 KiB of WebP (SV-06.13).
pub const THUMBNAIL_BODY_LIMIT_BYTES: usize = 256 * 1024;

/// The largest body that names a place: far more than a team's id needs.
const PLACE_BODY_LIMIT_BYTES: usize = 4 * 1024;

/// `GET /diagrams` (SV-06.6, SV-06.12), `POST /diagrams` (SV-06.1) and `GET`, `PUT` and
/// `DELETE /diagrams/{diagram_id}` (SV-06.2 to SV-06.5), whose bodies are bounded by
/// `max_diagram_bytes` (SV-05.8), and `PUT`
/// and `GET /diagrams/{diagram_id}/thumbnail` (SV-06.13, SV-06.14), whose upload has a smaller
/// limit of its own: set on the method, it sits closer to the handler than the router's, so it
/// is the one that counts. `PUT` and `DELETE /diagrams/{diagram_id}/favorite` (DM-10.1) mark and
/// unmark the diagram as one of the user's favorites, without a body.
/// `PUT /diagrams/{diagram_id}/place` moves it, and `GET` says before what that does (DM-06.4,
/// DM-06.5).
pub fn diagram_routes(max_diagram_bytes: usize) -> Router<AppState> {
    let one_diagram_routes = DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::GET, "", read_diagram)
        .route(Method::PUT, "", save_diagram)
        .route(Method::DELETE, "", delete_diagram)
        .route(Method::PUT, "/favorite", add_favorite)
        .route(Method::DELETE, "/favorite", remove_favorite)
        .route(Method::GET, "/place", read_move_outlook)
        .route_with_body_limit(Method::PUT, "/place", PLACE_BODY_LIMIT_BYTES, move_diagram)
        .route(Method::GET, "/thumbnail", read_thumbnail)
        .route_with_body_limit(
            Method::PUT,
            "/thumbnail",
            THUMBNAIL_BODY_LIMIT_BYTES,
            upload_thumbnail,
        )
        .into_router();
    Router::new()
        .route("/diagrams", get(list_diagrams).post(create_diagram))
        .merge(one_diagram_routes)
        .layer(DefaultBodyLimit::max(max_diagram_bytes))
}
