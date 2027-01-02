//! An event of the audit log: who caused it, what happened, and what may be told about it.

use std::net::IpAddr;

use serde::Serialize;
use serde_json::Value;
use time::OffsetDateTime;

use super::export::ExportFormat;
use super::kind::{AuditKind, AuditScope, AuditSubject};
use crate::features::access::level::AccessLevel;
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::sharing::repository::Visibility;
use crate::features::teams::groups::user_group::UserGroup;
use crate::features::teams::role::TeamRole;
use crate::features::users::instance_role::InstanceRole;

/// Who causes the events of one request, when and from where. The service gives it to a write, which
/// alone knows whether anything changed and what was there before.
#[derive(Clone, Copy, Debug)]
pub struct AuditSource<'a> {
    /// When it happens.
    pub at: OffsetDateTime,
    /// The person, `None` when no account vouches for them: the operator of the server, and whoever
    /// fails to sign in.
    pub actor_user_id: Option<&'a str>,
    /// Where the request came from. Only an event of the instance keeps it.
    pub client_address: Option<IpAddr>,
}

impl<'a> AuditSource<'a> {
    /// What a signed-in person does.
    pub fn by_user(user_id: &'a str, at: OffsetDateTime) -> Self {
        Self {
            at,
            actor_user_id: Some(user_id),
            client_address: None,
        }
    }

    /// What somebody does whom no account vouches for.
    pub fn by_nobody_known(at: OffsetDateTime) -> Self {
        Self {
            at,
            actor_user_id: None,
            client_address: None,
        }
    }

    /// The same with the address the request came from, for a write that can cause an event of the
    /// instance.
    pub fn from_address(self, client_address: IpAddr) -> Self {
        Self {
            client_address: Some(client_address),
            ..self
        }
    }
}

/// One event to store.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AuditEvent<'a> {
    /// What happened.
    pub kind: AuditKind,
    /// The team whose log it is in, `None` for the instance's.
    pub team_id: Option<&'a str>,
    /// The id of what it is about, of the type the kind names.
    pub subject_id: &'a str,
    /// What changed.
    pub details: AuditDetails,
}

impl<'a> AuditEvent<'a> {
    /// An event for the log of this team.
    pub fn of_team(
        kind: AuditKind,
        team_id: &'a str,
        subject_id: &'a str,
        details: AuditDetails,
    ) -> Self {
        debug_assert_eq!(kind.scope(), AuditScope::Team, "{kind:?}");
        Self {
            kind,
            team_id: Some(team_id),
            subject_id,
            details,
        }
    }

    /// An event for the log of the instance.
    pub fn of_instance(kind: AuditKind, subject_id: &'a str, details: AuditDetails) -> Self {
        debug_assert_eq!(kind.scope(), AuditScope::Instance, "{kind:?}");
        Self {
            kind,
            team_id: None,
            subject_id,
            details,
        }
    }

    /// The person it is about beside whoever caused it, `None` when it is about nobody: the subject,
    /// whose level on a diagram changed, who tagged the version that was deleted, or for whom an API
    /// token acts.
    pub fn concerned_user_id(&self) -> Option<&str> {
        if self.kind.subject() == AuditSubject::User {
            return Some(self.subject_id);
        }
        self.details.user_id.as_deref()
    }
}

/// How somebody signed in, came to an account or got a new password.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AccountWay {
    /// With the account's password.
    Password,
    /// At the organization's sign-in provider.
    Provider,
    /// The first account of the instance, on `/setup`.
    Setup,
    /// By public sign-up.
    SignUp,
    /// With the link of an invitation.
    Invitation,
    /// With a link that was sent by mail.
    Mail,
    /// With the operator's `reset-password` command.
    Command,
}

/// Why a sign-in to an existing account failed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SignInFailure {
    /// The password was wrong.
    WrongPassword,
    /// The password was right, or the provider vouched for them, and the account is suspended
    /// (SV-10.3, TM-08.7).
    AccountSuspended,
    /// The password was right, and the admin lets only instance admins sign in with one (TM-08.8).
    PasswordSignInOff,
}

/// Which way a diagram was moved, seen from the team whose log tells it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum MoveDirection {
    /// The diagram came into the team.
    Into,
    /// The diagram left the team.
    OutOf,
}

/// A value before and after, `None` where there was or is none.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
struct Change<Value> {
    old: Option<Value>,
    new: Option<Value>,
}

/// The user group a member came into or left, or whose level on a diagram changed, with the name it
/// had then.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
struct NamedGroup {
    id: String,
    name: String,
}

/// What an API token was called and could do. Never the token, its hash or its last characters.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
struct NamedApiToken {
    name: String,
    scope: &'static str,
    /// RFC 3339 text.
    expires_at: String,
}

/// What an event tells beside its ids, stored as JSON. The fields are private and each constructor
/// takes only what may be stored, so a person's name or email, a token or anything from inside a
/// diagram has no way in (SV-12.3).
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct AuditDetails {
    /// The name of a team or a user group.
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<Change<String>>,
    /// A role in a team or on the instance, as its text.
    #[serde(skip_serializing_if = "Option::is_none")]
    role: Option<Change<&'static str>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    level: Option<Change<AccessLevel>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    group: Option<NamedGroup>,
    /// The API token that was made or revoked.
    #[serde(skip_serializing_if = "Option::is_none")]
    api_token: Option<NamedApiToken>,
    /// The person whose level on a diagram changed, who tagged a version or for whom an API token acts.
    #[serde(skip_serializing_if = "Option::is_none")]
    user_id: Option<String>,
    /// The invitation to a diagram.
    #[serde(skip_serializing_if = "Option::is_none")]
    invitation_id: Option<String>,
    /// The version of a diagram.
    #[serde(skip_serializing_if = "Option::is_none")]
    version_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    visibility: Option<Change<Visibility>>,
    /// Which way a diagram was moved.
    #[serde(skip_serializing_if = "Option::is_none")]
    direction: Option<MoveDirection>,
    /// The value of a setting that may be shown.
    #[serde(skip_serializing_if = "Option::is_none")]
    value: Option<Change<Value>>,
    /// The value of the provider's claim whose people a team takes.
    #[serde(skip_serializing_if = "Option::is_none")]
    claim_value: Option<String>,
    /// How an account was used, made or given a password, or that a membership came from the provider.
    #[serde(skip_serializing_if = "Option::is_none")]
    way: Option<AccountWay>,
    /// Why a sign-in failed, when it was not for a wrong password.
    #[serde(skip_serializing_if = "Option::is_none")]
    failure: Option<SignInFailure>,
    /// The name of the provider of a person's own AI key. Never the key, the model or the address.
    #[serde(skip_serializing_if = "Option::is_none")]
    ai_provider: Option<String>,
    /// The kind of file the log was exported as.
    #[serde(skip_serializing_if = "Option::is_none")]
    format: Option<ExportFormat>,
}

impl AuditDetails {
    /// Nothing but the ids.
    pub fn none() -> Self {
        Self::default()
    }

    /// Another name of a team.
    pub fn team_renamed(old_name: &str, new_name: &str) -> Self {
        Self {
            name: Some(Change {
                old: Some(old_name.to_owned()),
                new: Some(new_name.to_owned()),
            }),
            ..Self::default()
        }
    }

    /// A role in a team before and after: no old one for somebody who comes in or is invited, no new
    /// one for somebody who goes or whose invitation is revoked.
    pub fn role(old_role: Option<TeamRole>, new_role: Option<TeamRole>) -> Self {
        Self {
            role: Some(Change {
                old: old_role.map(TeamRole::as_str),
                new: new_role.map(TeamRole::as_str),
            }),
            ..Self::default()
        }
    }

    /// The same for a membership that follows the sign-in provider (TM-10).
    pub fn role_by_provider(old_role: Option<TeamRole>, new_role: Option<TeamRole>) -> Self {
        Self {
            way: Some(AccountWay::Provider),
            ..Self::role(old_role, new_role)
        }
    }

    /// The role that people with this value of the provider's claim get in a team, before and after. An
    /// admin of the team entered the value: it is no claim of anybody.
    pub fn role_of_claim_value(
        claim_value: &str,
        old_role: Option<TeamRole>,
        new_role: Option<TeamRole>,
    ) -> Self {
        Self {
            claim_value: Some(claim_value.to_owned()),
            ..Self::role(old_role, new_role)
        }
    }

    /// A role on the instance before and after.
    pub fn instance_role(old_role: InstanceRole, new_role: InstanceRole) -> Self {
        Self {
            role: Some(Change {
                old: Some(old_role.as_str()),
                new: Some(new_role.as_str()),
            }),
            ..Self::default()
        }
    }

    /// A user group before and after, `None` before it was made and after it was deleted. A group
    /// that stays tells only what changed about it.
    pub fn group(old_group: Option<&UserGroup>, new_group: Option<&UserGroup>) -> Self {
        let name = Change {
            old: old_group.map(|group| group.name.clone()),
            new: new_group.map(|group| group.name.clone()),
        };
        let level = Change {
            old: old_group.and_then(|group| group.default_level),
            new: new_group.and_then(|group| group.default_level),
        };
        Self {
            name: (name.old != name.new).then_some(name),
            level: (level.old != level.new).then_some(level),
            ..Self::default()
        }
    }

    /// The user group a member is put into or taken out of.
    pub fn group_of_member(group: &UserGroup) -> Self {
        Self {
            group: Some(NamedGroup {
                id: group.id.clone(),
                name: group.name.clone(),
            }),
            ..Self::default()
        }
    }

    /// The level a person has on a diagram by a direct grant, `None` without one.
    pub fn level_of_user(
        user_id: &str,
        old_level: Option<AccessLevel>,
        new_level: Option<AccessLevel>,
    ) -> Self {
        Self {
            user_id: Some(user_id.to_owned()),
            ..Self::level(old_level, new_level)
        }
    }

    /// The level a user group gives on a diagram, `None` without a grant.
    pub fn level_of_group(
        group_id: &str,
        group_name: &str,
        old_level: Option<AccessLevel>,
        new_level: Option<AccessLevel>,
    ) -> Self {
        Self {
            group: Some(NamedGroup {
                id: group_id.to_owned(),
                name: group_name.to_owned(),
            }),
            ..Self::level(old_level, new_level)
        }
    }

    /// The level an invitation to a diagram gives: no old one when it is made, no new one when it is
    /// revoked.
    pub fn level_of_invitation(
        invitation_id: &str,
        old_level: Option<AccessLevel>,
        new_level: Option<AccessLevel>,
    ) -> Self {
        Self {
            invitation_id: Some(invitation_id.to_owned()),
            ..Self::level(old_level, new_level)
        }
    }

    fn level(old_level: Option<AccessLevel>, new_level: Option<AccessLevel>) -> Self {
        Self {
            level: Some(Change {
                old: old_level,
                new: new_level,
            }),
            ..Self::default()
        }
    }

    /// Who can open a diagram, before and after.
    pub fn visibility(old_visibility: Visibility, new_visibility: Visibility) -> Self {
        Self {
            visibility: Some(Change {
                old: Some(old_visibility),
                new: Some(new_visibility),
            }),
            ..Self::default()
        }
    }

    /// Which way a diagram was moved. Never the other place: who reads this log may not know that it
    /// exists.
    pub fn moved(direction: MoveDirection) -> Self {
        Self {
            direction: Some(direction),
            ..Self::default()
        }
    }

    /// A version of a diagram and who tagged it, `None` when their account is gone. Never its name,
    /// which is from inside the diagram.
    pub fn version(version_id: &str, author_user_id: Option<&str>) -> Self {
        Self {
            version_id: Some(version_id.to_owned()),
            user_id: author_user_id.map(str::to_owned),
            ..Self::default()
        }
    }

    /// An API token and the person it acts for, with the expiry as RFC 3339 text.
    pub fn api_token(user_id: &str, name: &str, scope: ApiTokenScope, expires_at: String) -> Self {
        Self {
            user_id: Some(user_id.to_owned()),
            api_token: Some(NamedApiToken {
                name: name.to_owned(),
                scope: scope.as_str(),
                expires_at,
            }),
            ..Self::default()
        }
    }

    /// The provider of a person's own AI key, by its name in the list.
    pub fn ai_provider(provider_name: &str) -> Self {
        Self {
            ai_provider: Some(provider_name.to_owned()),
            ..Self::default()
        }
    }

    /// The value of a setting. Only for one whose definition says that the log may show it; any
    /// other has [`AuditDetails::none`], which says only that it changed.
    pub fn setting_value(old_value: Value, new_value: Value) -> Self {
        Self {
            value: Some(Change {
                old: Some(old_value),
                new: Some(new_value),
            }),
            ..Self::default()
        }
    }

    /// The way somebody signed in, came to an account or got a new password.
    pub fn way(way: AccountWay) -> Self {
        Self {
            way: Some(way),
            ..Self::default()
        }
    }

    /// A sign-in that failed. A wrong password is the usual case and is not told.
    pub fn failed_sign_in(way: AccountWay, failure: SignInFailure) -> Self {
        Self {
            failure: (failure != SignInFailure::WrongPassword).then_some(failure),
            ..Self::way(way)
        }
    }

    /// The kind of file the log was exported as.
    pub fn export_format(format: ExportFormat) -> Self {
        Self {
            format: Some(format),
            ..Self::default()
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn group(name: &str, default_level: Option<AccessLevel>) -> UserGroup {
        UserGroup {
            id: "editors".to_owned(),
            name: name.to_owned(),
            default_level,
            is_everyone: false,
        }
    }

    fn json_of(details: AuditDetails) -> serde_json::Value {
        serde_json::to_value(details).expect("details are JSON")
    }

    // AC: SV-12.7
    #[test]
    fn sv_12_7_an_event_names_the_other_person_it_is_about() {
        let removed = AuditEvent::of_team(
            AuditKind::MemberRemoved,
            "shop",
            "mary",
            AuditDetails::none(),
        );
        assert_eq!(removed.concerned_user_id(), Some("mary"));
        let given = AuditEvent::of_team(
            AuditKind::DiagramAccessGiven,
            "shop",
            "library",
            AuditDetails::level_of_user("mary", None, Some(AccessLevel::View)),
        );
        assert_eq!(given.concerned_user_id(), Some("mary"));
        let renamed = AuditEvent::of_team(
            AuditKind::TeamRenamed,
            "shop",
            "shop",
            AuditDetails::team_renamed("Shop", "Store"),
        );
        assert_eq!(renamed.concerned_user_id(), None);
    }

    // AC: SV-12.1
    #[test]
    fn sv_12_1_details_hold_the_old_and_the_new_value_of_what_changed() {
        let editors = group("Editors", Some(AccessLevel::Edit));
        let writers = group("Writers", Some(AccessLevel::Edit));
        let without_level = group("Editors", None);
        for (details, expected) in [
            (AuditDetails::none(), json!({})),
            (
                AuditDetails::team_renamed("Shop", "Store"),
                json!({ "name": { "old": "Shop", "new": "Store" } }),
            ),
            (
                AuditDetails::role(Some(TeamRole::Member), Some(TeamRole::Admin)),
                json!({ "role": { "old": "member", "new": "admin" } }),
            ),
            (
                AuditDetails::role(None, Some(TeamRole::Member)),
                json!({ "role": { "old": null, "new": "member" } }),
            ),
            (
                AuditDetails::group(None, Some(&editors)),
                json!({
                    "name": { "old": null, "new": "Editors" },
                    "level": { "old": null, "new": "edit" },
                }),
            ),
            (
                AuditDetails::group(Some(&editors), Some(&writers)),
                json!({ "name": { "old": "Editors", "new": "Writers" } }),
            ),
            (
                AuditDetails::group(Some(&editors), Some(&without_level)),
                json!({ "level": { "old": "edit", "new": null } }),
            ),
            (
                AuditDetails::group_of_member(&editors),
                json!({ "group": { "id": "editors", "name": "Editors" } }),
            ),
            (
                AuditDetails::level_of_user("mary", None, Some(AccessLevel::View)),
                json!({ "user_id": "mary", "level": { "old": null, "new": "view" } }),
            ),
            (
                AuditDetails::level_of_group("editors", "Editors", Some(AccessLevel::Edit), None),
                json!({
                    "group": { "id": "editors", "name": "Editors" },
                    "level": { "old": "edit", "new": null },
                }),
            ),
            (
                AuditDetails::level_of_invitation("pending", None, Some(AccessLevel::Comment)),
                json!({ "invitation_id": "pending", "level": { "old": null, "new": "comment" } }),
            ),
            (
                AuditDetails::visibility(Visibility::Private, Visibility::Public),
                json!({ "visibility": { "old": "private", "new": "public" } }),
            ),
            (
                AuditDetails::moved(MoveDirection::Into),
                json!({ "direction": "into" }),
            ),
            (
                AuditDetails::moved(MoveDirection::OutOf),
                json!({ "direction": "out_of" }),
            ),
            (
                AuditDetails::version("first", Some("mary")),
                json!({ "version_id": "first", "user_id": "mary" }),
            ),
            (
                AuditDetails::version("first", None),
                json!({ "version_id": "first" }),
            ),
            (
                AuditDetails::api_token(
                    "mary",
                    "Schema script",
                    ApiTokenScope::ReadWrite,
                    "2027-03-13T09:30:00Z".to_owned(),
                ),
                json!({
                    "user_id": "mary",
                    "api_token": {
                        "name": "Schema script",
                        "scope": "read_write",
                        "expires_at": "2027-03-13T09:30:00Z",
                    },
                }),
            ),
            (
                AuditDetails::setting_value(json!(null), json!(20)),
                json!({ "value": { "old": null, "new": 20 } }),
            ),
            (
                AuditDetails::way(AccountWay::SignUp),
                json!({ "way": "sign_up" }),
            ),
            (
                AuditDetails::export_format(ExportFormat::Csv),
                json!({ "format": "csv" }),
            ),
        ] {
            assert_eq!(json_of(details), expected);
        }
    }
}
