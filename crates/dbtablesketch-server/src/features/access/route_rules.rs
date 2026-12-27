//! The table of every route below one diagram and the row of decision D24's rights matrix that
//! decides who may use it (TM-03.1). The routers of diagram paths are built from it by
//! [`DiagramRouter`], so a route without a row stops the server and every test before the first
//! request. `tests/diagram_route_levels.rs` sends each row's request with every level.

use axum::http::Method;

use super::level::AccessLevel;
use super::ruled_router::{RuledRoute, RuledRouter};

/// The path of one diagram, under `/api`, which every path of the table is below.
pub const DIAGRAM_PATH: &str = "/diagrams/{diagram_id}";

/// A row of the rights matrix for diagrams (decision D24): what a person wants to do, and with it
/// the lowest level that may.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RightsRow {
    /// A1: open the diagram, its thumbnail and versions, star it, and leave it as a guest.
    Open,
    /// A2: take part in its discussions.
    Discuss,
    /// A3: change it, tag versions and delete one's own.
    Change,
    /// A4: decide who has access and who can open it, delete another person's version, and delete the diagram.
    Administer,
}

impl RightsRow {
    /// The lowest level that may do what the row names.
    pub fn needed_level(self) -> AccessLevel {
        match self {
            Self::Open => AccessLevel::View,
            Self::Discuss => AccessLevel::Comment,
            Self::Change => AccessLevel::Edit,
            Self::Administer => AccessLevel::Admin,
        }
    }
}

/// One line of the table, its path below [`DIAGRAM_PATH`].
pub type RouteRule = RuledRoute<RightsRow>;

const fn rule(method: Method, path: &'static str, row: RightsRow) -> RouteRule {
    RouteRule { method, path, row }
}

/// Every route below one diagram. A route whose row depends on what the request names has a line
/// for each: deleting a version is `Change` for one's own and `Administer` for another person's.
pub const ROUTE_RULES: &[RouteRule] = &[
    rule(Method::GET, "", RightsRow::Open),
    rule(Method::PUT, "", RightsRow::Change),
    rule(Method::DELETE, "", RightsRow::Administer),
    rule(Method::PUT, "/favorite", RightsRow::Open),
    rule(Method::DELETE, "/favorite", RightsRow::Open),
    rule(Method::GET, "/thumbnail", RightsRow::Open),
    rule(Method::PUT, "/thumbnail", RightsRow::Change),
    rule(Method::GET, "/live", RightsRow::Open),
    rule(Method::GET, "/versions", RightsRow::Open),
    rule(Method::POST, "/versions", RightsRow::Change),
    rule(Method::GET, "/versions/{version_id}", RightsRow::Open),
    rule(Method::DELETE, "/versions/{version_id}", RightsRow::Change),
    rule(
        Method::DELETE,
        "/versions/{version_id}",
        RightsRow::Administer,
    ),
    rule(Method::PUT, "/visibility", RightsRow::Administer),
    rule(Method::POST, "/share-link", RightsRow::Administer),
    rule(Method::PUT, "/share-image", RightsRow::Change),
    rule(Method::GET, "/access", RightsRow::Administer),
    rule(Method::DELETE, "/access/me", RightsRow::Open),
    rule(
        Method::PUT,
        "/access/users/{user_id}",
        RightsRow::Administer,
    ),
    rule(
        Method::DELETE,
        "/access/users/{user_id}",
        RightsRow::Administer,
    ),
    rule(
        Method::PUT,
        "/access/groups/{group_id}",
        RightsRow::Administer,
    ),
    rule(
        Method::DELETE,
        "/access/groups/{group_id}",
        RightsRow::Administer,
    ),
    rule(Method::POST, "/invitations", RightsRow::Administer),
    rule(
        Method::DELETE,
        "/invitations/{invitation_id}",
        RightsRow::Administer,
    ),
];

/// Builds a feature's routes below one diagram, each only when the table has a line for it.
pub type DiagramRouter = RuledRouter<RightsRow>;

impl DiagramRouter {
    /// A router without routes that takes those of `rules`, which is [`ROUTE_RULES`] outside tests.
    pub fn from_rules(rules: &'static [RouteRule]) -> Self {
        Self::below(
            DIAGRAM_PATH,
            "ROUTE_RULES (features/access/route_rules.rs)",
            rules,
        )
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::features::access::ruled_router::source_files_with;

    async fn answer_nothing() {}

    // AC: TM-03.1
    #[test]
    fn tm_03_1_every_line_of_the_table_can_be_a_route() {
        let mut diagram_router = DiagramRouter::from_rules(ROUTE_RULES);
        let mut added_routes: Vec<(&Method, &str)> = Vec::new();
        for rule in ROUTE_RULES {
            if !added_routes.contains(&(&rule.method, rule.path)) {
                diagram_router =
                    diagram_router.route(rule.method.clone(), rule.path, answer_nothing);
                added_routes.push((&rule.method, rule.path));
            }
        }
        assert!(diagram_router.into_router().has_routes());
    }

    // AC: TM-03.1
    #[test]
    #[should_panic(expected = "GET /diagrams/{diagram_id} has no row in ROUTE_RULES")]
    fn tm_03_1_a_route_whose_row_is_missing_is_refused() {
        let rules_without_opening = &ROUTE_RULES[1..];
        let _ =
            DiagramRouter::from_rules(rules_without_opening).route(Method::GET, "", answer_nothing);
    }

    // AC: TM-03.1
    #[test]
    #[should_panic(expected = "PATCH /diagrams/{diagram_id} has no row in ROUTE_RULES")]
    fn tm_03_1_a_new_method_on_a_path_of_the_table_needs_a_row_of_its_own() {
        let _ = DiagramRouter::from_rules(ROUTE_RULES).route(Method::PATCH, "", answer_nothing);
    }

    // AC: TM-03.1
    #[test]
    fn tm_03_1_no_other_file_writes_a_route_below_a_diagram() {
        // In two pieces, so this line is not one of those it looks for.
        let route_text = ["\"/diagrams", "/{"].concat();
        assert_eq!(
            source_files_with(&route_text),
            [Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("src")
                .join("features")
                .join("access")
                .join("route_rules.rs")],
            "routes below a diagram are added with DiagramRouter"
        );
    }
}
