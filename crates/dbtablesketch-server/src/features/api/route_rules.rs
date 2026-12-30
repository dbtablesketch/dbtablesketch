//! The table of every route of `/v1` and the row of decision D24's rights matrix for the API that
//! decides which token opens it (AP-01.3, AP-01.4). The routes are built from it by [`V1Router`], so
//! one without a line stops the server and every test before the first request. `tests/v1_door.rs`
//! sends each line's request.

use axum::extract::FromRef;
use axum::handler::Handler;
use axum::http::Method;
use axum::middleware::from_fn_with_state;

use super::closed_api::refuse_while_closed;
use super::request_limit::RequestLimitService;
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

/// The path of what one diagram's database looks like, under `/v1`.
pub const DIAGRAM_SCHEMA_PATH: &str = "/diagrams/{diagram_id}/schema";

/// The path of one diagram's whole document, under `/v1`.
pub const DIAGRAM_DOCUMENT_PATH: &str = "/diagrams/{diagram_id}/schema-full";

/// The path of the proposals sent for one diagram, under `/v1`.
pub const DIAGRAM_PROPOSALS_PATH: &str = "/diagrams/{diagram_id}/proposals";

/// The path of one proposal, under `/v1`.
pub const PROPOSAL_PATH: &str = "/proposals/{proposal_id}";

/// The path of a dialect's column types, under `/v1`.
pub const DATA_TYPES_PATH: &str = "/data-types";

/// The path of the format of a patch, under `/v1`.
pub const SCHEMA_PATCH_CONTRACT_PATH: &str = "/schema-patch-contract";

/// The path of the API's description, under `/v1`.
pub const OPENAPI_DOCUMENT_PATH: &str = "/openapi.json";

/// A row of the rights matrix for the API (decision D24). What the token's person may do is the
/// service's to judge.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TokenRightsRow {
    /// No row of the matrix: what everybody may read, without a token (AP-11.1).
    Everybody,
    /// T1: list the diagrams of the token's place.
    ListDiagrams,
    /// T2: read one diagram of the token's place, its schema and its whole document.
    ReadDiagram,
    /// T3: make a diagram in the token's place.
    CreateDiagram,
    /// T4: read what a program needs to write input, the column types and the format of a patch.
    ReadReference,
    /// T5: send a proposal for a diagram of the token's place, which its person has at least comment on.
    SendProposal,
    /// T6: read what became of a proposal for a diagram of the token's place.
    ReadProposal,
}

impl TokenRightsRow {
    /// The lowest scope that opens the row's routes, `None` when they need no token.
    pub fn needed_scope(self) -> Option<ApiTokenScope> {
        match self {
            Self::Everybody => None,
            Self::ListDiagrams | Self::ReadDiagram | Self::ReadReference | Self::ReadProposal => {
                Some(ApiTokenScope::Read)
            }
            Self::CreateDiagram | Self::SendProposal => Some(ApiTokenScope::ReadWrite),
        }
    }
}

/// One line of the table, its path under `/v1`.
pub type V1Route = RuledRoute<TokenRightsRow>;

/// Every route of `/v1`.
pub const V1_ROUTE_RULES: &[V1Route] = &[
    V1Route {
        method: Method::GET,
        path: OPENAPI_DOCUMENT_PATH,
        row: TokenRightsRow::Everybody,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: DIAGRAMS_PATH,
        row: TokenRightsRow::ListDiagrams,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::POST,
        path: DIAGRAMS_PATH,
        row: TokenRightsRow::CreateDiagram,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: DIAGRAM_PATH,
        row: TokenRightsRow::ReadDiagram,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: DIAGRAM_SCHEMA_PATH,
        row: TokenRightsRow::ReadDiagram,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: DIAGRAM_DOCUMENT_PATH,
        row: TokenRightsRow::ReadDiagram,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: DATA_TYPES_PATH,
        row: TokenRightsRow::ReadReference,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: SCHEMA_PATCH_CONTRACT_PATH,
        row: TokenRightsRow::ReadReference,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::POST,
        path: DIAGRAM_PROPOSALS_PATH,
        row: TokenRightsRow::SendProposal,
        audit_kinds: WRITES_NO_EVENT,
    },
    V1Route {
        method: Method::GET,
        path: PROPOSAL_PATH,
        row: TokenRightsRow::ReadProposal,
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

    /// Adds a route that answers everybody, also while the API is closed. The admin's limit does not
    /// count it.
    ///
    /// # Panics
    ///
    /// When the route has no line, or one whose row needs a token.
    pub fn route_for_everybody<HandlerArguments, RouteHandler>(
        self,
        method: Method,
        path: &str,
        handler: RouteHandler,
    ) -> Self
    where
        RouteHandler: Handler<HandlerArguments, AppState>,
        HandlerArguments: 'static,
    {
        self.route_behind(
            method,
            path,
            |row, method_router| {
                assert!(
                    row.needed_scope().is_none(),
                    "{path} needs a token: add it with route_with_token"
                );
                method_router
            },
            handler,
        )
    }

    /// Adds a route that answers only while the API is open (AP-10.8), and only a working token with the
    /// scope its row needs, as often as the admin's limit allows (AP-10.4). Another method on its path is
    /// refused before any of it is looked at, and is not counted.
    ///
    /// # Panics
    ///
    /// When the route has no line, or one whose row needs no token.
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
        let request_limit = RequestLimitService::from_ref(state);
        self.route_behind(
            method,
            path,
            |row, method_router| {
                let needed_scope = row.needed_scope().unwrap_or_else(|| {
                    panic!("{path} needs no token: add it with route_for_everybody")
                });
                let token_check = TokenCheck {
                    api_tokens,
                    needed_scope,
                    can_allow_anonymous: false,
                    request_limit,
                };
                // The last layer is the first to see a request, so a closed API reads no token
                // and counts nothing.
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

    // AC: AP-01.3
    #[test]
    #[should_panic(expected = "/diagrams needs a token")]
    fn ap_01_3_a_route_that_needs_a_token_is_not_open_to_everybody() {
        let _ = V1Router::from_v1_rules(V1_ROUTE_RULES).route_for_everybody(
            Method::GET,
            DIAGRAMS_PATH,
            answer_nothing,
        );
    }
}
