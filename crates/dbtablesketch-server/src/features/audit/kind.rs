//! The kinds of events, with the name each is stored by, whose log it is in and what it is about.

/// Whose log an event is in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AuditScope {
    /// The log of one team, which its owners and admins read. It goes with the team.
    Team,
    /// The log of the instance, which its admin reads.
    Instance,
}

/// What an event is about.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AuditSubject {
    /// A team.
    Team,
    /// A person.
    User,
    /// A user group.
    Group,
    /// An invitation to a team or to the instance.
    Invitation,
    /// A diagram.
    Diagram,
    /// An API token, by its id, which is no secret.
    ApiToken,
    /// A setting of the instance, by its key.
    Setting,
    /// The instance itself.
    Instance,
}

impl AuditSubject {
    /// The subject's type as the database writes it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Team => "team",
            Self::User => "user",
            Self::Group => "group",
            Self::Invitation => "invitation",
            Self::Diagram => "diagram",
            Self::ApiToken => "api_token",
            Self::Setting => "setting",
            Self::Instance => "instance",
        }
    }
}

/// What happened.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AuditKind {
    /// A team got another name.
    TeamRenamed,
    /// A team was deleted with everything in it.
    TeamDeleted,
    /// Somebody came into the team, by an invitation or because the provider says so.
    MemberJoined,
    /// A member got another role.
    MemberRoleChanged,
    /// A member was removed.
    MemberRemoved,
    /// A member left, deleted their account, or is no member any more to the provider.
    MemberLeft,
    /// A user group was made.
    GroupCreated,
    /// A user group got another name or default level.
    GroupChanged,
    /// A user group was deleted.
    GroupDeleted,
    /// A member was put into a user group.
    GroupMemberAdded,
    /// A member was taken out of a user group.
    GroupMemberRemoved,
    /// People with a value of the provider's claim come into the team from now on, or with another role.
    ClaimValueAdded,
    /// They do not any more.
    ClaimValueRemoved,
    /// Somebody was invited to the team.
    InvitationCreated,
    /// An invitation to the team was revoked.
    InvitationRevoked,
    /// A member made an API token that opens the team (AP-01.7).
    ApiTokenCreated,
    /// Such a token was revoked, by its person or by an owner or admin of the team.
    ApiTokenRevoked,
    /// A person or a group got a level on a diagram.
    DiagramAccessGiven,
    /// A person's or a group's level on a diagram changed.
    DiagramAccessChanged,
    /// A person or a group lost their level on a diagram.
    DiagramAccessRemoved,
    /// Somebody from outside the team came onto a diagram by an invitation.
    DiagramGuestJoined,
    /// A guest left a diagram.
    DiagramGuestLeft,
    /// Somebody was invited to a diagram.
    DiagramInvitationCreated,
    /// An invitation to a diagram was revoked.
    DiagramInvitationRevoked,
    /// A diagram became public or private.
    DiagramVisibilityChanged,
    /// A public diagram got a new link.
    DiagramShareLinkReplaced,
    /// Another person's version of a diagram was deleted.
    DiagramVersionDeleted,
    /// A diagram came into the team or left it, by a move to another place.
    DiagramMoved,
    /// A diagram was deleted.
    DiagramDeleted,
    /// A setting of the instance got another value.
    SettingChanged,
    /// Somebody made an account and is signed in with it.
    AccountCreated,
    /// Somebody deleted their account, or the instance admin did.
    AccountDeleted,
    /// The instance admin suspended an account.
    AccountSuspended,
    /// The instance admin let a suspended person sign in again.
    AccountUnsuspended,
    /// Somebody became an instance admin or is none any more.
    AccountRoleChanged,
    /// The instance admin removed the photo of an account (AC-07.7).
    AccountPhotoRemoved,
    /// The instance admin invited somebody to make an account.
    AccountInvitationCreated,
    /// The instance admin revoked such an invitation.
    AccountInvitationRevoked,
    /// Somebody made an API token for their own diagrams (AP-01.7).
    AccountApiTokenCreated,
    /// Somebody revoked such a token.
    AccountApiTokenRevoked,
    /// Somebody gave a key of their own for the assistant (AI-13.7).
    AccountAiKeySet,
    /// Somebody changed it, its provider, its model or whether it is used.
    AccountAiKeyChanged,
    /// Somebody deleted it.
    AccountAiKeyDeleted,
    /// Somebody signed in.
    SignedIn,
    /// Somebody tried to sign in to an account and gave a wrong password, or the right one of a
    /// suspended account.
    SignInFailed,
    /// Somebody ended all their sessions.
    SignedOutEverywhere,
    /// Somebody set another password, knowing the old one.
    PasswordChanged,
    /// An account got another password without the old one.
    PasswordReset,
    /// An account got another email address.
    EmailChanged,
    /// Somebody connected their account to the organization's sign-in provider.
    ProviderConnected,
    /// Somebody ended that connection.
    ProviderDisconnected,
    /// Somebody exported the log of a team.
    TeamLogExported,
    /// The instance admin exported the log of the instance.
    InstanceLogExported,
}

/// What the log knows about a kind.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct AuditKindEntry {
    name: &'static str,
    scope: AuditScope,
    subject: AuditSubject,
}

const fn of_team(name: &'static str, subject: AuditSubject) -> AuditKindEntry {
    AuditKindEntry {
        name,
        scope: AuditScope::Team,
        subject,
    }
}

const fn of_instance(name: &'static str, subject: AuditSubject) -> AuditKindEntry {
    AuditKindEntry {
        name,
        scope: AuditScope::Instance,
        subject,
    }
}

impl AuditKind {
    /// Every kind, for reading one by its name.
    pub const ALL: [Self; 53] = [
        Self::TeamRenamed,
        Self::TeamDeleted,
        Self::MemberJoined,
        Self::MemberRoleChanged,
        Self::MemberRemoved,
        Self::MemberLeft,
        Self::GroupCreated,
        Self::GroupChanged,
        Self::GroupDeleted,
        Self::GroupMemberAdded,
        Self::GroupMemberRemoved,
        Self::ClaimValueAdded,
        Self::ClaimValueRemoved,
        Self::InvitationCreated,
        Self::InvitationRevoked,
        Self::ApiTokenCreated,
        Self::ApiTokenRevoked,
        Self::DiagramAccessGiven,
        Self::DiagramAccessChanged,
        Self::DiagramAccessRemoved,
        Self::DiagramGuestJoined,
        Self::DiagramGuestLeft,
        Self::DiagramInvitationCreated,
        Self::DiagramInvitationRevoked,
        Self::DiagramVisibilityChanged,
        Self::DiagramShareLinkReplaced,
        Self::DiagramVersionDeleted,
        Self::DiagramMoved,
        Self::DiagramDeleted,
        Self::SettingChanged,
        Self::AccountCreated,
        Self::AccountDeleted,
        Self::AccountSuspended,
        Self::AccountUnsuspended,
        Self::AccountRoleChanged,
        Self::AccountPhotoRemoved,
        Self::AccountInvitationCreated,
        Self::AccountInvitationRevoked,
        Self::AccountApiTokenCreated,
        Self::AccountApiTokenRevoked,
        Self::AccountAiKeySet,
        Self::AccountAiKeyChanged,
        Self::AccountAiKeyDeleted,
        Self::SignedIn,
        Self::SignInFailed,
        Self::SignedOutEverywhere,
        Self::PasswordChanged,
        Self::PasswordReset,
        Self::EmailChanged,
        Self::ProviderConnected,
        Self::ProviderDisconnected,
        Self::TeamLogExported,
        Self::InstanceLogExported,
    ];

    /// The one table of the kinds. A name is stored, so it never changes.
    const fn entry(self) -> AuditKindEntry {
        use AuditSubject::{ApiToken, Diagram, Group, Instance, Invitation, Setting, Team, User};
        match self {
            Self::TeamRenamed => of_team("team_renamed", Team),
            Self::TeamDeleted => of_instance("team_deleted", Team),
            Self::MemberJoined => of_team("member_joined", User),
            Self::MemberRoleChanged => of_team("member_role_changed", User),
            Self::MemberRemoved => of_team("member_removed", User),
            Self::MemberLeft => of_team("member_left", User),
            Self::GroupCreated => of_team("group_created", Group),
            Self::GroupChanged => of_team("group_changed", Group),
            Self::GroupDeleted => of_team("group_deleted", Group),
            Self::GroupMemberAdded => of_team("group_member_added", User),
            Self::GroupMemberRemoved => of_team("group_member_removed", User),
            Self::ClaimValueAdded => of_team("claim_value_added", Team),
            Self::ClaimValueRemoved => of_team("claim_value_removed", Team),
            Self::InvitationCreated => of_team("invitation_created", Invitation),
            Self::InvitationRevoked => of_team("invitation_revoked", Invitation),
            Self::ApiTokenCreated => of_team("api_token_created", ApiToken),
            Self::ApiTokenRevoked => of_team("api_token_revoked", ApiToken),
            Self::DiagramAccessGiven => of_team("diagram_access_given", Diagram),
            Self::DiagramAccessChanged => of_team("diagram_access_changed", Diagram),
            Self::DiagramAccessRemoved => of_team("diagram_access_removed", Diagram),
            Self::DiagramGuestJoined => of_team("diagram_guest_joined", Diagram),
            Self::DiagramGuestLeft => of_team("diagram_guest_left", Diagram),
            Self::DiagramInvitationCreated => of_team("diagram_invitation_created", Diagram),
            Self::DiagramInvitationRevoked => of_team("diagram_invitation_revoked", Diagram),
            Self::DiagramVisibilityChanged => of_team("diagram_visibility_changed", Diagram),
            Self::DiagramShareLinkReplaced => of_team("diagram_share_link_replaced", Diagram),
            Self::DiagramVersionDeleted => of_team("diagram_version_deleted", Diagram),
            Self::DiagramMoved => of_team("diagram_moved", Diagram),
            Self::DiagramDeleted => of_team("diagram_deleted", Diagram),
            Self::SettingChanged => of_instance("setting_changed", Setting),
            Self::AccountCreated => of_instance("account_created", User),
            Self::AccountDeleted => of_instance("account_deleted", User),
            Self::AccountSuspended => of_instance("account_suspended", User),
            Self::AccountUnsuspended => of_instance("account_unsuspended", User),
            Self::AccountRoleChanged => of_instance("account_role_changed", User),
            Self::AccountPhotoRemoved => of_instance("account_photo_removed", User),
            Self::AccountInvitationCreated => of_instance("account_invitation_created", Invitation),
            Self::AccountInvitationRevoked => of_instance("account_invitation_revoked", Invitation),
            Self::AccountApiTokenCreated => of_instance("account_api_token_created", ApiToken),
            Self::AccountApiTokenRevoked => of_instance("account_api_token_revoked", ApiToken),
            Self::AccountAiKeySet => of_instance("account_ai_key_set", User),
            Self::AccountAiKeyChanged => of_instance("account_ai_key_changed", User),
            Self::AccountAiKeyDeleted => of_instance("account_ai_key_deleted", User),
            Self::SignedIn => of_instance("signed_in", User),
            Self::SignInFailed => of_instance("sign_in_failed", User),
            Self::SignedOutEverywhere => of_instance("signed_out_everywhere", User),
            Self::PasswordChanged => of_instance("password_changed", User),
            Self::PasswordReset => of_instance("password_reset", User),
            Self::EmailChanged => of_instance("email_changed", User),
            Self::ProviderConnected => of_instance("provider_connected", User),
            Self::ProviderDisconnected => of_instance("provider_disconnected", User),
            Self::TeamLogExported => of_team("team_log_exported", Team),
            Self::InstanceLogExported => of_instance("instance_log_exported", Instance),
        }
    }

    /// The kind as the database writes it.
    pub fn as_str(self) -> &'static str {
        self.entry().name
    }

    /// The kind with this name in this log, `None` for a name none of the log's kinds has.
    pub fn parse(name: &str, scope: AuditScope) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|kind| kind.as_str() == name && kind.scope() == scope)
    }

    /// The kind of suspending an account, or of ending that.
    pub fn of_suspension(is_suspended: bool) -> Self {
        if is_suspended {
            Self::AccountSuspended
        } else {
            Self::AccountUnsuspended
        }
    }

    /// Whose log it is in.
    pub fn scope(self) -> AuditScope {
        self.entry().scope
    }

    /// What it is about.
    pub fn subject(self) -> AuditSubject {
        self.entry().subject
    }
}

/// What a request that changes nothing the log is about says in a table of routes.
pub const WRITES_NO_EVENT: &[AuditKind] = &[];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_kind_is_read_by_its_name_in_its_own_log_only() {
        // In two pieces, so these lines are not among those it counts.
        let entry_count = ["=> of_team", "=> of_instance"]
            .map(|text| {
                include_str!("kind.rs")
                    .matches(&[text, "("].concat())
                    .count()
            })
            .iter()
            .sum::<usize>();
        assert_eq!(AuditKind::ALL.len(), entry_count, "a kind is not in ALL");
        for kind in AuditKind::ALL {
            let other_scope = match kind.scope() {
                AuditScope::Team => AuditScope::Instance,
                AuditScope::Instance => AuditScope::Team,
            };
            assert_eq!(AuditKind::parse(kind.as_str(), kind.scope()), Some(kind));
            assert_eq!(AuditKind::parse(kind.as_str(), other_scope), None);
        }
    }
}
