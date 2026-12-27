//! The folder endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::{get, patch};

use super::handlers::{
    create_own_folder, create_team_folder, delete_own_folder, delete_team_folder, list_own_folders,
    list_team_folders, put_diagram_in_folder, rename_own_folder, rename_team_folder,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::features::teams::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// The folders of the user's own diagrams at `/folders`, those of a team below the team (rows B1 and
/// B2), and `PUT /diagrams/{diagram_id}/folder` (row A3).
pub fn folder_routes() -> Router<AppState> {
    let one_team_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "/folders", list_team_folders)
        .route(Method::POST, "/folders", create_team_folder)
        .route(Method::PATCH, "/folders/{folder_id}", rename_team_folder)
        .route(Method::DELETE, "/folders/{folder_id}", delete_team_folder)
        .into_router();
    let one_diagram_routes = DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::PUT, "/folder", put_diagram_in_folder)
        .into_router();
    Router::new()
        .route("/folders", get(list_own_folders).post(create_own_folder))
        .route(
            "/folders/{folder_id}",
            patch(rename_own_folder).delete(delete_own_folder),
        )
        .merge(one_team_routes)
        .merge(one_diagram_routes)
}
