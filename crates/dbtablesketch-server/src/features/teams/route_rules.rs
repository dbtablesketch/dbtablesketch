//! The table of every route below one team and the row of decision D24's rights matrix that decides
//! who may use it (TM-02.1). `tests/team_route_roles.rs` sends each row's request with every role.

use axum::http::Method;

use super::role::TeamRole;
use crate::features::access::ruled_router::{RuledRoute, RuledRouter};

/// The path of one team, under `/api`, which every path of the table is below.
pub const TEAM_PATH: &str = "/teams/{team_id}";

/// A row of the rights matrix for teams (decision D24): what a person wants to do, and with it the
/// lowest role that may.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TeamRightsRow {
    /// B1: see the team, its members and its user groups.
    See,
    /// B3: leave the team.
    Leave,
    /// B5: rename the team, change or remove members who are no owners, and run its user groups and
    /// invitations.
    Manage,
    /// B6: make or unmake an owner, remove one, and delete the team.
    ManageOwners,
}

impl TeamRightsRow {
    /// The lowest role that may do what the row names.
    pub fn needed_role(self) -> TeamRole {
        match self {
            Self::See | Self::Leave => TeamRole::Member,
            Self::Manage => TeamRole::Admin,
            Self::ManageOwners => TeamRole::Owner,
        }
    }
}

/// One line of the table, its path below [`TEAM_PATH`].
pub type TeamRouteRule = RuledRoute<TeamRightsRow>;

const fn rule(method: Method, path: &'static str, row: TeamRightsRow) -> TeamRouteRule {
    TeamRouteRule { method, path, row }
}

/// Every route below one team. Row B2 has none: a diagram is made in a team at `POST /diagrams`,
/// which `tests/team_diagrams.rs` sends with every role. A route whose row depends on whom the request names has a line for
/// each: changing or removing a member is `Manage`, and `ManageOwners` when an owner is concerned.
pub const TEAM_ROUTE_RULES: &[TeamRouteRule] = &[
    rule(Method::GET, "", TeamRightsRow::See),
    rule(Method::PATCH, "", TeamRightsRow::Manage),
    rule(Method::DELETE, "", TeamRightsRow::ManageOwners),
    rule(Method::GET, "/members", TeamRightsRow::See),
    rule(Method::DELETE, "/members/me", TeamRightsRow::Leave),
    rule(Method::PATCH, "/members/{user_id}", TeamRightsRow::Manage),
    rule(
        Method::PATCH,
        "/members/{user_id}",
        TeamRightsRow::ManageOwners,
    ),
    rule(Method::DELETE, "/members/{user_id}", TeamRightsRow::Manage),
    rule(
        Method::DELETE,
        "/members/{user_id}",
        TeamRightsRow::ManageOwners,
    ),
    rule(Method::GET, "/groups", TeamRightsRow::See),
    rule(Method::POST, "/groups", TeamRightsRow::Manage),
    rule(Method::PATCH, "/groups/{group_id}", TeamRightsRow::Manage),
    rule(Method::DELETE, "/groups/{group_id}", TeamRightsRow::Manage),
    rule(
        Method::PUT,
        "/groups/{group_id}/members/{user_id}",
        TeamRightsRow::Manage,
    ),
    rule(
        Method::DELETE,
        "/groups/{group_id}/members/{user_id}",
        TeamRightsRow::Manage,
    ),
    rule(Method::GET, "/invitations", TeamRightsRow::Manage),
    rule(Method::POST, "/invitations", TeamRightsRow::Manage),
    rule(
        Method::DELETE,
        "/invitations/{invitation_id}",
        TeamRightsRow::Manage,
    ),
];

/// Builds the routes below one team, each only when the table has a line for it.
pub type TeamRouter = RuledRouter<TeamRightsRow>;

impl TeamRouter {
    /// A router without routes that takes those of `rules`, which is [`TEAM_ROUTE_RULES`] outside
    /// tests.
    pub fn from_team_rules(rules: &'static [TeamRouteRule]) -> Self {
        Self::below(
            TEAM_PATH,
            "TEAM_ROUTE_RULES (features/teams/route_rules.rs)",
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

    // AC: TM-02.1
    #[test]
    #[should_panic(expected = "GET /teams/{team_id} has no row in TEAM_ROUTE_RULES")]
    fn tm_02_1_a_route_whose_row_is_missing_is_refused() {
        let rules_without_seeing = &TEAM_ROUTE_RULES[1..];
        let _ = TeamRouter::from_team_rules(rules_without_seeing).route(
            Method::GET,
            "",
            answer_nothing,
        );
    }

    // AC: TM-02.1
    #[test]
    fn tm_02_1_no_other_file_writes_a_route_below_a_team() {
        // In two pieces, so this line is not one of those it looks for.
        let route_text = ["\"/teams", "/{"].concat();
        assert_eq!(
            source_files_with(&route_text),
            [Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("src")
                .join("features")
                .join("teams")
                .join("route_rules.rs")],
            "routes below a team are added with TeamRouter"
        );
    }
}
