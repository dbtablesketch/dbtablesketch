//! The table of every route below the instance and who may use it: row C2 of decision D24's rights
//! matrix, or anyone. `tests/audit_events_of_settings.rs` sends each line's request.

use axum::http::Method;

use crate::features::access::ruled_router::{RuledRoute, RuledRouter};
use crate::features::audit::kind::{AuditKind, WRITES_NO_EVENT};

/// The path of the instance, under `/api`, which every path of the table is below.
pub const INSTANCE_PATH: &str = "/instance";

/// Who may send a request about the instance.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InstanceRightsRow {
    /// No row of the matrix: anyone, also signed out, for what the signed-out pages need (SV-05.7).
    Anyone,
    /// C2: only the instance admin.
    Administer,
}

/// One line of the table, its path below [`INSTANCE_PATH`].
pub type InstanceRouteRule = RuledRoute<InstanceRightsRow>;

const fn rule(
    method: Method,
    path: &'static str,
    row: InstanceRightsRow,
    audit_kinds: &'static [AuditKind],
) -> InstanceRouteRule {
    InstanceRouteRule {
        method,
        path,
        row,
        audit_kinds,
    }
}

/// Every route below the instance. The test mail and the update check change nothing that is stored,
/// so they write no event.
pub const INSTANCE_ROUTE_RULES: &[InstanceRouteRule] = &[
    rule(
        Method::GET,
        "/public",
        InstanceRightsRow::Anyone,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/settings",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/settings",
        InstanceRightsRow::Administer,
        &[AuditKind::SettingChanged],
    ),
    rule(
        Method::GET,
        "/email",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/email",
        InstanceRightsRow::Administer,
        &[AuditKind::SettingChanged],
    ),
    rule(
        Method::POST,
        "/email/test",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/single-sign-on",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/single-sign-on",
        InstanceRightsRow::Administer,
        &[AuditKind::SettingChanged],
    ),
    rule(
        Method::GET,
        "/assistant",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/assistant",
        InstanceRightsRow::Administer,
        &[AuditKind::SettingChanged],
    ),
    rule(
        Method::POST,
        "/assistant/test",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/update-check",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/update-check",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/users",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::PUT,
        "/users/{user_id}/suspension",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountSuspended],
    ),
    rule(
        Method::DELETE,
        "/users/{user_id}/suspension",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountUnsuspended],
    ),
    rule(
        Method::PUT,
        "/users/{user_id}/role",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountRoleChanged],
    ),
    rule(
        Method::DELETE,
        "/users/{user_id}/avatar",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountPhotoRemoved],
    ),
    rule(
        Method::GET,
        "/users/{user_id}/deletion",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    // With the events of the person's teams, as deleting one's own account writes them.
    rule(
        Method::DELETE,
        "/users/{user_id}",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountDeleted],
    ),
    rule(
        Method::GET,
        "/invitations",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::POST,
        "/invitations",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountInvitationCreated],
    ),
    rule(
        Method::POST,
        "/invitations/{invitation_id}/send-again",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountInvitationCreated],
    ),
    rule(
        Method::DELETE,
        "/invitations/{invitation_id}",
        InstanceRightsRow::Administer,
        &[AuditKind::AccountInvitationRevoked],
    ),
    rule(
        Method::GET,
        "/audit",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/audit/people",
        InstanceRightsRow::Administer,
        WRITES_NO_EVENT,
    ),
    rule(
        Method::GET,
        "/audit/export",
        InstanceRightsRow::Administer,
        &[AuditKind::InstanceLogExported],
    ),
];

/// Builds the routes below the instance, each only when the table has a line for it.
pub type InstanceRouter = RuledRouter<InstanceRightsRow>;

impl InstanceRouter {
    /// A router without routes that takes those of `rules`, which is [`INSTANCE_ROUTE_RULES`]
    /// outside tests.
    pub fn from_instance_rules(rules: &'static [InstanceRouteRule]) -> Self {
        Self::below(
            INSTANCE_PATH,
            "INSTANCE_ROUTE_RULES (features/instance/route_rules.rs)",
            rules,
        )
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;
    use crate::features::access::ruled_router::source_files_with;

    /// The requests of row C2 that are no `GET` and still change nothing that is stored.
    const CHANGING_NOTHING: [&str; 3] = ["/email/test", "/assistant/test", "/update-check"];

    async fn answer_nothing() {}

    // AC: SV-12.1
    #[test]
    #[should_panic(expected = "PATCH /instance/settings has no row in INSTANCE_ROUTE_RULES")]
    fn sv_12_1_a_route_of_the_instance_without_a_row_is_refused() {
        let _ = InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES).route(
            Method::PATCH,
            "/settings",
            answer_nothing,
        );
    }

    // AC: SV-12.1
    #[test]
    fn sv_12_1_every_route_of_row_c2_that_changes_something_names_its_event() {
        for rule in INSTANCE_ROUTE_RULES {
            let changes_something = rule.path == "/audit/export"
                || (rule.method != Method::GET && !CHANGING_NOTHING.contains(&rule.path));
            assert_eq!(
                !rule.audit_kinds.is_empty(),
                changes_something,
                "{} {INSTANCE_PATH}{}: what does it write to the audit log?",
                rule.method,
                rule.path
            );
            assert!(
                rule.method == Method::GET || rule.row == InstanceRightsRow::Administer,
                "{} {INSTANCE_PATH}{} is not for anyone",
                rule.method,
                rule.path
            );
        }
    }

    // AC: SV-12.1
    #[test]
    fn sv_12_1_no_file_writes_a_route_below_the_instance_by_itself() {
        // In two pieces, so this line is not one of those it looks for.
        let route_text = ["\"/instance", "/"].concat();
        assert_eq!(
            source_files_with(&route_text),
            Vec::<PathBuf>::new(),
            "routes below the instance are added with InstanceRouter"
        );
    }
}
