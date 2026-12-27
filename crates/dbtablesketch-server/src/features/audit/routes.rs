//! The paths of the audit log, merged into the API at `/api`. There is only `GET`: no request changes
//! or deletes an event (SV-12.4).

use axum::Router;
use axum::http::Method;

use super::handlers::{
    export_instance_log, export_team_log, find_people_of_instance_log, find_people_of_team_log,
    read_instance_log, read_team_log,
};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::features::teams::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// Reading, searching and exporting the instance's log (row C2) and a team's (row B5).
pub fn audit_routes() -> Router<AppState> {
    let instance_log_routes = InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/audit", read_instance_log)
        .route(Method::GET, "/audit/people", find_people_of_instance_log)
        .route(Method::GET, "/audit/export", export_instance_log)
        .into_router();
    let team_log_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "/audit", read_team_log)
        .route(Method::GET, "/audit/people", find_people_of_team_log)
        .route(Method::GET, "/audit/export", export_team_log)
        .into_router();
    instance_log_routes.merge(team_log_routes)
}
