//! The table of every route below one team and the row of decision D24's rights matrix that decides
//! who may use it (TM-02.1). `tests/team_route_roles.rs` sends each row's request with every role.

use axum::http::Method;

use super::role::TeamRole;
use crate::features::access::ruled_router::{RuledRoute, RuledRouter};
use crate::features::audit::kind::{AuditKind, WRITES_NO_EVENT};

/// The path of one team, under `/api`, which every path of the table is below.
pub const TEAM_PATH: &str = "/teams/{team_id}";

/// A row of the rights matrix for teams (decision D24): what a person wants to do, and with it the
/// lowest role that may.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TeamRightsRow {
    /// B1: see the team, its members, its user groups and its folders.
    See,
    /// B2: make diagrams in the team, and make, rename and delete its folders.
    AddContent,
    /// B3: leave the team.
    Leave,
    /// B5: rename the team, change or remove members who are no owners, run its user groups,
    /// invitations and the values of the provider's claim (TM-10.1), see and revoke the API tokens that
    /// open it (AP-01.7), and read and export its audit log.
    Manage,
    /// B6: make or unmake an owner, remove one, and delete the team.
    ManageOwners,
}

impl TeamRightsRow {
    /// The lowest role that may do what the row names.
    pub fn needed_role(self) -> TeamRole {
        match self {
            Self::See | Self::AddContent | Self::Leave => TeamRole::Member,
            Self::Manage => TeamRole::Admin,
            Self::ManageOwners => TeamRole::Owner,
        }
    }
}

/// One line of the table, its path below [`TEAM_PATH`].
pub type TeamRouteRule = RuledRoute<TeamRightsRow>;

const fn rule(
    method: Method,
    path: &'static str,
    row: TeamRightsRow,
    audit_kinds: &'static [AuditKind],
) -> TeamRouteRule {
    TeamRouteRule {
        method,
        path,
        row,
        audit_kinds,
    }
}

/// Every route below one team. Of row B2 only the folders are here: a diagram is made in a team at `POST /diagrams`,
/// which `tests/team_diagrams.rs` sends with every role. A route whose row depends on whom the request names has a line for
/// each: changing or removing a member is `Manage`, and `ManageOwners` when an owner is concerned.
pub const TEAM_ROUTE_RULES: &[TeamRouteRule] = &[
    rule(Method::GET, "", TeamRightsRow::See, WRITES_NO_EVENT),
    rule(
        Method::PATCH,
        "",
        TeamRightsRow::Manage,
        &[AuditKind::TeamRenamed],
    ),
    rule(
        Method::DELETE,
        "",
        TeamRightsRow::ManageOwners,
        &[AuditKind::TeamDeleted],
    ),
    rule(Method::GET, "/members", TeamRightsRow::See, WRITES_NO_EVENT),
    rule(
        Method::DELETE,
        "/members/me",
        TeamRightsRow::Leave,
        &[AuditKind::MemberLeft],
    ),
    rule(
        Method::PATCH,
        "/members/{user_id}",
        TeamRightsRow::Manage,
        &[AuditKind::MemberRoleChanged],
    ),
    rule(
        Method::PATCH,
        "/members/{user_id}",
        TeamRightsRow::ManageOwners,
        &[AuditKind::MemberRoleChanged],
    ),
    rule(
        Method::DELETE,
        "/members/{user_id}",
        TeamRightsRow::Manage,
        &[AuditKind::MemberRemoved],
    ),
    rule(
        Method::DELETE,
        "/members/{user_id}",
        TeamRightsRow::ManageOwners,
        &[AuditKind::MemberRemoved],
    ),
    rule(
        Method::GET,
        "/claim-values",
        TeamRightsRow::Manage,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/claim-values",
        TeamRightsRow::Manage,
        &[AuditKind::ClaimValueAdded],
    ),
    rule(
        Method::DELETE,
        "/claim-values",
        TeamRightsRow::Manage,
        &[AuditKind::ClaimValueRemoved],
    ),
    rule(Method::GET, "/groups", TeamRightsRow::See, WRITES_NO_EVENT),
    rule(
        Method::POST,
        "/groups",
        TeamRightsRow::Manage,
        &[AuditKind::GroupCreated],
    ),
    rule(
        Method::PATCH,
        "/groups/{group_id}",
        TeamRightsRow::Manage,
        &[AuditKind::GroupChanged],
    ),
    rule(
        Method::DELETE,
        "/groups/{group_id}",
        TeamRightsRow::Manage,
        &[AuditKind::GroupDeleted],
    ),
    rule(
        Method::PUT,
        "/groups/{group_id}/members/{user_id}",
        TeamRightsRow::Manage,
        &[AuditKind::GroupMemberAdded],
    ),
    rule(
        Method::DELETE,
        "/groups/{group_id}/members/{user_id}",
        TeamRightsRow::Manage,
        &[AuditKind::GroupMemberRemoved],
    ),
    rule(Method::GET, "/folders", TeamRightsRow::See, WRITES_NO_EVENT),
    rule(
        Method::POST,
        "/folders",
        TeamRightsRow::AddContent,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PATCH,
        "/folders/{folder_id}",
        TeamRightsRow::AddContent,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/folders/{folder_id}",
        TeamRightsRow::AddContent,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/invitations",
        TeamRightsRow::Manage,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/invitations",
        TeamRightsRow::Manage,
        &[AuditKind::InvitationCreated],
    ),
    rule(
        Method::POST,
        "/invitations/{invitation_id}/send-again",
        TeamRightsRow::Manage,
        &[AuditKind::InvitationCreated],
    ),
    rule(
        Method::DELETE,
        "/invitations/{invitation_id}",
        TeamRightsRow::Manage,
        &[AuditKind::InvitationRevoked],
    ),
    rule(
        Method::GET,
        "/tokens",
        TeamRightsRow::Manage,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::DELETE,
        "/tokens/{token_id}",
        TeamRightsRow::Manage,
        &[AuditKind::ApiTokenRevoked],
    ),
    rule(
        Method::GET,
        "/audit",
        TeamRightsRow::Manage,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/audit/people",
        TeamRightsRow::Manage,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/audit/export",
        TeamRightsRow::Manage,
        &[AuditKind::TeamLogExported],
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

    // AC: SV-12.1
    #[test]
    fn sv_12_1_every_route_of_rows_b5_and_b6_that_changes_something_names_its_event() {
        for rule in TEAM_ROUTE_RULES {
            let changes_something = rule.method != Method::GET || rule.path == "/audit/export";
            let is_logged = ![TeamRightsRow::See, TeamRightsRow::AddContent].contains(&rule.row);
            assert_eq!(
                !rule.audit_kinds.is_empty(),
                changes_something && is_logged,
                "{} {TEAM_PATH}{}: what does it write to the audit log?",
                rule.method,
                rule.path
            );
        }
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
