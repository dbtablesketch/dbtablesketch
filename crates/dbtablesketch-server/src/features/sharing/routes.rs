//! The sharing endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{
    list_shared_versions, make_new_link, read_share_image, read_shared_diagram,
    read_shared_version, set_visibility, upload_share_image,
};
use super::public_routes::{
    PUBLIC_ROUTES, PublicRouter, SHARE_IMAGE_PATH, SHARED_DIAGRAM_PATH, SHARED_VERSION_PATH,
    SHARED_VERSIONS_PATH,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The largest body changing the visibility takes: 1 KiB, far above `{"visibility":"private"}`.
pub const VISIBILITY_BODY_LIMIT_BYTES: usize = 1024;

/// The largest share image the upload takes: 5 MiB of PNG (SH-04.2).
pub const SHARE_IMAGE_BODY_LIMIT_BYTES: usize = 5 * 1024 * 1024;

/// What the shared view's page paths start with, before the share id (SH-01.5).
pub const SHARED_VIEW_PATH_PREFIX: &str = "/s/";

/// What the embed's page paths start with, before the share id (SH-03.2).
pub const EMBED_PATH_PREFIX: &str = "/embed/";

/// What every path with a share id in it starts with (decision D21): the API, the shared view and
/// the embed.
pub const SHARE_ID_PATH_PREFIXES: [&str; 3] =
    ["/api/shared/", SHARED_VIEW_PATH_PREFIX, EMBED_PATH_PREFIX];

/// The owner's `PUT /diagrams/{diagram_id}/visibility` (SH-01.1),
/// `POST /diagrams/{diagram_id}/share-link` (SH-02.4) and
/// `PUT /diagrams/{diagram_id}/share-image` (SH-04.2), and everyone's `GET /shared/{share_id}`
/// (SH-01.2) with its `image.png` (SH-04.3) and `versions` (VH-06.2), which answer 405 to any other
/// method (SH-01.4).
pub fn sharing_routes() -> Router<AppState> {
    let one_diagram_routes = DiagramRouter::from_rules(ROUTE_RULES)
        .route_with_body_limit(
            Method::PUT,
            "/visibility",
            VISIBILITY_BODY_LIMIT_BYTES,
            set_visibility,
        )
        .route(Method::POST, "/share-link", make_new_link)
        .route_with_body_limit(
            Method::PUT,
            "/share-image",
            SHARE_IMAGE_BODY_LIMIT_BYTES,
            upload_share_image,
        )
        .into_router();
    PublicRouter::from_public_routes(PUBLIC_ROUTES)
        .route(Method::GET, SHARED_DIAGRAM_PATH, read_shared_diagram)
        .route(Method::GET, SHARE_IMAGE_PATH, read_share_image)
        .route(Method::GET, SHARED_VERSIONS_PATH, list_shared_versions)
        .route(Method::GET, SHARED_VERSION_PATH, read_shared_version)
        .into_router()
        .merge(one_diagram_routes)
}
