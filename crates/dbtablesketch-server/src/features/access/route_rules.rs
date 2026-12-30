//! The table of every route below one diagram and the row of decision D24's rights matrix that
//! decides who may use it (TM-03.1). The routers of diagram paths are built from it by
//! [`DiagramRouter`], so a route without a row stops the server and every test before the first
//! request. `tests/diagram_route_levels.rs` sends each row's request with every level.

use axum::http::Method;

use super::level::AccessLevel;
use super::ruled_router::{RuledRoute, RuledRouter};
use crate::features::audit::kind::{AuditKind, WRITES_NO_EVENT};

/// The path of one diagram, under `/api`, which every path of the table is below.
pub const DIAGRAM_PATH: &str = "/diagrams/{diagram_id}";

/// A row of the rights matrix for diagrams (decision D24): what a person wants to do, and with it
/// the lowest level that may.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RightsRow {
    /// A1: open the diagram, its thumbnail, versions, discussions and proposals, star it, get a token for
    /// its private embed, and leave it as a guest.
    Open,
    /// A2: take part in its discussions, see who can be mentioned there, change and delete what one wrote
    /// there, and delete one's own proposals.
    Discuss,
    /// A3: change it, ask the assistant about it, put it in a folder, tag versions and delete one's own,
    /// delete anybody's message, discussion or proposal, and apply, decline and reopen a proposal.
    Change,
    /// A4: decide who has access and who can open it, delete another person's version, and delete the diagram.
    Administer,
    /// A4 and A5: move it to another place. A personal diagram needs its owner and a team's an owner
    /// or admin of the team, so a grant of the level admin alone is refused too
    /// (`features/diagrams/place.rs`).
    MoveOut,
}

impl RightsRow {
    /// The lowest level that may do what the row names.
    pub fn needed_level(self) -> AccessLevel {
        match self {
            Self::Open => AccessLevel::View,
            Self::Discuss => AccessLevel::Comment,
            Self::Change => AccessLevel::Edit,
            Self::Administer | Self::MoveOut => AccessLevel::Admin,
        }
    }
}

/// One line of the table, its path below [`DIAGRAM_PATH`].
pub type RouteRule = RuledRoute<RightsRow>;

const fn rule(
    method: Method,
    path: &'static str,
    row: RightsRow,
    audit_kinds: &'static [AuditKind],
) -> RouteRule {
    RouteRule {
        method,
        path,
        row,
        audit_kinds,
    }
}

/// Every route below one diagram. A route whose row depends on what the request names has a line
/// for each: deleting a version is `Change` for one's own and `Administer` for another person's, and
/// deleting a message, a discussion or a proposal `Discuss` for one's own and `Change` for another person's.
pub const ROUTE_RULES: &[RouteRule] = &[
    rule(Method::GET, "", RightsRow::Open, WRITES_NO_EVENT),
    rule(Method::PUT, "", RightsRow::Change, WRITES_NO_EVENT),
    rule(
        Method::DELETE,
        "",
        RightsRow::Administer,
        &[AuditKind::DiagramDeleted],
    ),
    rule(Method::PUT, "/favorite", RightsRow::Open, WRITES_NO_EVENT),
    rule(
        Method::DELETE,
        "/favorite",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(Method::GET, "/thumbnail", RightsRow::Open, WRITES_NO_EVENT),
    rule(
        Method::PUT,
        "/thumbnail",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(Method::PUT, "/folder", RightsRow::Change, WRITES_NO_EVENT),
    rule(Method::GET, "/place", RightsRow::MoveOut, WRITES_NO_EVENT),
    rule(
        Method::PUT,
        "/place",
        RightsRow::MoveOut,
        &[AuditKind::DiagramMoved],
    ),
    rule(Method::GET, "/live", RightsRow::Open, WRITES_NO_EVENT),
    rule(Method::GET, "/versions", RightsRow::Open, WRITES_NO_EVENT),
    rule(
        Method::POST,
        "/versions",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/versions/{version_id}",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/versions/{version_id}",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/versions/{version_id}",
        RightsRow::Administer,
        &[AuditKind::DiagramVersionDeleted],
    ),
    rule(
        Method::PUT,
        "/visibility",
        RightsRow::Administer,
        &[AuditKind::DiagramVisibilityChanged],
    ),
    rule(
        Method::POST,
        "/share-link",
        RightsRow::Administer,
        &[AuditKind::DiagramShareLinkReplaced],
    ),
    rule(
        Method::PUT,
        "/share-image",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/embed-tokens",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/discussions",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/discussions/summary",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/discussions/read",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/discussions/{thread_id}",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/discussions/{thread_id}/read",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/discussions/people",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/discussions",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/discussions/{thread_id}/messages",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/discussions/{thread_id}/status",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/discussions/{thread_id}/anchor",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/discussions/{thread_id}/messages/{message_id}",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/discussions/{thread_id}/messages/{message_id}",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/discussions/{thread_id}/messages/{message_id}",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/discussions/{thread_id}",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/discussions/{thread_id}",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(Method::GET, "/proposals", RightsRow::Open, WRITES_NO_EVENT),
    rule(
        Method::GET,
        "/proposals/{proposal_id}",
        RightsRow::Open,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/proposals/{proposal_id}",
        RightsRow::Discuss,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/proposals/{proposal_id}",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/proposals/{proposal_id}/apply",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/proposals/{proposal_id}/decline",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/proposals/{proposal_id}/reopen",
        RightsRow::Change,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/access",
        RightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/access/me",
        RightsRow::Open,
        &[AuditKind::DiagramGuestLeft],
    ),
    rule(
        Method::PUT,
        "/access/users/{user_id}",
        RightsRow::Administer,
        &[
            AuditKind::DiagramAccessGiven,
            AuditKind::DiagramAccessChanged,
        ],
    ),
    rule(
        Method::DELETE,
        "/access/users/{user_id}",
        RightsRow::Administer,
        &[AuditKind::DiagramAccessRemoved],
    ),
    rule(
        Method::PUT,
        "/access/groups/{group_id}",
        RightsRow::Administer,
        &[
            AuditKind::DiagramAccessGiven,
            AuditKind::DiagramAccessChanged,
        ],
    ),
    rule(
        Method::DELETE,
        "/access/groups/{group_id}",
        RightsRow::Administer,
        &[AuditKind::DiagramAccessRemoved],
    ),
    rule(
        Method::POST,
        "/invitations",
        RightsRow::Administer,
        &[AuditKind::DiagramInvitationCreated],
    ),
    rule(
        Method::POST,
        "/invitations/{invitation_id}/send-again",
        RightsRow::Administer,
        &[AuditKind::DiagramInvitationCreated],
    ),
    rule(
        Method::DELETE,
        "/invitations/{invitation_id}",
        RightsRow::Administer,
        &[AuditKind::DiagramInvitationRevoked],
    ),
    rule(
        Method::POST,
        "/assistant/answers",
        RightsRow::Change,
        WRITES_NO_EVENT,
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

    // AC: SV-12.1
    #[test]
    fn sv_12_1_every_route_of_row_a4_that_changes_something_names_its_event() {
        for rule in ROUTE_RULES {
            let changes_something = rule.method != Method::GET;
            let is_logged =
                rule.row.needed_level() == AccessLevel::Admin || rule.path == "/access/me";
            assert_eq!(
                !rule.audit_kinds.is_empty(),
                changes_something && is_logged,
                "{} {DIAGRAM_PATH}{}: what does it write to the audit log?",
                rule.method,
                rule.path
            );
        }
    }

    // AC: TM-03.1
    #[test]
    fn tm_03_1_no_other_file_writes_a_route_below_a_diagram() {
        // In two pieces, so this line is not one of those it looks for.
        let route_text = ["\"/diagrams", "/{"].concat();
        let features = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("src")
            .join("features");
        let mut files = source_files_with(&route_text);
        files.sort_unstable();
        // `/v1` has a table of its own, `V1_ROUTE_RULES`, whose router refuses a route without a line
        // too.
        assert_eq!(
            files,
            ["access", "api"].map(|feature| features.join(feature).join("route_rules.rs")),
            "routes below a diagram are added with DiagramRouter or V1Router"
        );
    }
}
