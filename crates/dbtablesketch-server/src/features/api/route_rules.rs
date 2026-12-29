//! The table of every route of `/v1` and the row of decision D24's rights matrix for the API that
//! decides which token opens it (AP-01.3, AP-01.4). The routes are built from it by [`V1Router`], so
//! one without a line stops the server and every test before the first request. `tests/v1_door.rs`
//! sends each line's request.

use axum::extract::FromRef;
use axum::handler::Handler;
use axum::http::Method;
use axum::middleware::from_fn_with_state;

use super::closed_api::refuse_while_closed;
use super::token_bearer::{TokenCheck, require_token};
use crate::features::access::route_rules::DIAGRAM_PATH;
use crate::features::access::ruled_router::{RuledRoute, RuledRouter};
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::api_tokens::service::ApiTokenService;
use crate::features::audit::kind::WRITES_NO_EVENT;
use crate::features::instance::service::InstanceSettingsService;
use crate::state::AppState;

/// The path of the diagrams of the token's place, under `/v1`.
pub const DIAGRAMS_PATH: &str = "/diagrams";

/// A row of the rights matrix for the API (decision D24). What the token's person may do is the
/// service's to judge.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TokenRightsRow {
    /// T1: list the diagrams of the token's place.
    ListDiagrams,
    /// T2: read one diagram of the token's place.
    ReadDiagram,
}

impl TokenRightsRow {
    /// The lowest scope that opens the row's routes.
    pub fn needed_scope(self) -> ApiTokenScope {
        match self {
            Self::ListDiagrams | Self::ReadDiagram => ApiTokenScope::Read,
        }
    }
}

/// One line of the table, its path under `/v1`.
pub type V1Route = RuledRoute<TokenRightsRow>;

/// Every route of `/v1`.
pub const V1_ROUTE_RULES: &[V1Route] = &[
    V1Route {
        method: Method::GET,
        path: DIAGRAMS_PATH,
        row: TokenRightsRow::ListDiagrams,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: DIAGRAM_PATH,
        row: TokenRightsRow::ReadDiagram,
        audit_kinds: WRITES_NO_EVENT,
    },
];

/// Builds the routes of `/v1`, each only when the table has a line for it.
pub type V1Router = RuledRouter<TokenRightsRow>;

impl V1Router {
    /// A router without routes that takes those of `rules`, which is [`V1_ROUTE_RULES`] outside tests.
    pub fn from_v1_rules(rules: &'static [V1Route]) -> Self {
        Self::below("", "V1_ROUTE_RULES (features/api/route_rules.rs)", rules)
    }

    /// Adds a route that answers only while the API is open (AP-10.8), and only a working token with the
    /// scope its row needs. Another method on its path is refused before either is looked at.
    pub fn route_with_token<HandlerArguments, RouteHandler>(
        self,
        state: &AppState,
        method: Method,
        path: &str,
        handler: RouteHandler,
    ) -> Self
    where
        RouteHandler: Handler<HandlerArguments, AppState>,
        HandlerArguments: 'static,
    {
        let api_tokens = ApiTokenService::from_ref(state);
        let instance_settings = InstanceSettingsService::from_ref(state);
        self.route_behind(
            method,
            path,
            |row, method_router| {
                let token_check = TokenCheck {
                    api_tokens,
                    needed_scope: row.needed_scope(),
                };
                // The last layer is the first to see a request, so a closed API reads no token.
                method_router
                    .route_layer(from_fn_with_state(token_check, require_token))
                    .route_layer(from_fn_with_state(instance_settings, refuse_while_closed))
            },
            handler,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn answer_nothing() {}

    // AC: AP-01.3
    #[test]
    #[should_panic(expected = "POST /diagrams/{diagram_id} has no row in V1_ROUTE_RULES")]
    fn ap_01_3_a_route_without_a_row_is_refused() {
        let _ = V1Router::from_v1_rules(V1_ROUTE_RULES).route(
            Method::POST,
            DIAGRAM_PATH,
            answer_nothing,
        );
    }
}
