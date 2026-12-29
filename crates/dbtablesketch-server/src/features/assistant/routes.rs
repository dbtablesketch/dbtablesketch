//! The assistant's endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{
    answer_question, read_assistant_settings, save_assistant_settings, send_test_request,
};
use super::suggestion::LARGEST_SUGGESTION_BYTES;
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// The largest body of a question: the largest suggestion to go on with, and 2 MiB, far above the part
/// of a chat that is sent.
pub const QUESTION_BODY_LIMIT_BYTES: usize = LARGEST_SUGGESTION_BYTES + 2 * 1024 * 1024;

/// `GET` and `PUT /instance/assistant` (AI-01.1), `POST /instance/assistant/test` (AI-11.1) and `POST
/// /diagrams/{diagram_id}/assistant/answers` (AI-01.5).
pub fn assistant_routes() -> Router<AppState> {
    let instance_routes = InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/assistant", read_assistant_settings)
        .route(Method::PUT, "/assistant", save_assistant_settings)
        .route(Method::POST, "/assistant/test", send_test_request)
        .into_router();
    DiagramRouter::from_rules(ROUTE_RULES)
        .route_with_body_limit(
            Method::POST,
            "/assistant/answers",
            QUESTION_BODY_LIMIT_BYTES,
            answer_question,
        )
        .into_router()
        .merge(instance_routes)
}
