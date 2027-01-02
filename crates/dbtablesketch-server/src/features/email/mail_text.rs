//! What each kind of mail says (SV-11.7). A kind gives its subject and its paragraphs, and the text
//! part and the HTML part are both made from them here, so they always say the same. Names people
//! chose are safe wherever a kind puts them: every line break and control character is taken out and
//! the HTML part escapes them. A mail loads nothing: it has no image, font or style.
//!
//! Every kind is in this file and in [`example_of_every_kind`], which the tests go through.

use time::{OffsetDateTime, UtcOffset};

use super::mail_sender::Mail;
use crate::features::access::level::AccessLevel;
use crate::features::teams::role::TeamRole;

/// A kind of mail, with what one mail of it needs.
pub trait MailKind: Send + Sync {
    /// The name in log lines. It never holds anything of the mail itself.
    fn name(&self) -> &'static str;

    /// The subject.
    fn subject(&self) -> String;

    /// What the mail says, from top to bottom.
    fn paragraphs(&self) -> Vec<Paragraph>;

    /// The links that turn this kind off, for a kind its reader can turn off: they end the mail and
    /// stand in its headers.
    fn unsubscribe_links(&self) -> Option<&UnsubscribeLinks> {
        None
    }
}

/// How the reader of a mail turns its kind off (AC-06.6).
#[derive(Clone)]
pub struct UnsubscribeLinks {
    /// The page that asks first.
    pub page_link: String,
    /// The address a mail service sends its one-click request to, which has to be HTTPS (RFC 8058);
    /// `None` on a server without it.
    pub one_click_address: Option<String>,
}

/// A part of a mail's text.
pub enum Paragraph {
    /// Plain text.
    Text(String),
    /// A line of text and the address it is about, which the HTML part makes a link.
    Link {
        /// The line above the address.
        introduction: String,
        /// The address, which this server made from its public URL.
        address: String,
    },
}

impl Mail {
    /// The mail of this kind to one person.
    pub fn new(recipient_address: String, kind: &dyn MailKind) -> Self {
        let mut paragraphs = kind.paragraphs();
        let unsubscribe_links = kind.unsubscribe_links();
        if let Some(links) = unsubscribe_links {
            paragraphs.push(Paragraph::Link {
                introduction: "To stop getting emails like this one, open this link:".to_owned(),
                address: links.page_link.clone(),
            });
        }
        let texts: Vec<_> = paragraphs.iter().map(Paragraph::to_text).collect();
        let htmls: Vec<_> = paragraphs.iter().map(Paragraph::to_html).collect();
        Self {
            kind_name: kind.name(),
            recipient_address,
            subject: one_line(&kind.subject()),
            text: texts.join("\n"),
            html: htmls.concat(),
            one_click_unsubscribe_address: unsubscribe_links
                .and_then(|links| links.one_click_address.clone())
                .filter(|address| is_header_address(address)),
        }
    }
}

impl Paragraph {
    fn to_text(&self) -> String {
        match self {
            Self::Text(text) => format!("{}\n", one_line(text)),
            Self::Link {
                introduction,
                address,
            } => format!("{}\n{}\n", one_line(introduction), one_line(address)),
        }
    }

    fn to_html(&self) -> String {
        match self {
            Self::Text(text) => format!("<p>{}</p>\n", escaped_line(text)),
            Self::Link {
                introduction,
                address,
            } => {
                let introduction = escaped_line(introduction);
                let address = escaped_line(address);
                format!("<p>{introduction}<br>\n<a href=\"{address}\">{address}</a></p>\n")
            }
        }
    }
}

/// Whether the address can stand between the angle brackets of a header as it is.
fn is_header_address(address: &str) -> bool {
    address
        .bytes()
        .all(|byte| byte.is_ascii_graphic() && !b"<>,".contains(&byte))
}

/// The text on one line: each run of white space and control characters becomes one space.
fn one_line(text: &str) -> String {
    let words: Vec<&str> = text
        .split(|character: char| character.is_whitespace() || character.is_control())
        .filter(|word| !word.is_empty())
        .collect();
    words.join(" ")
}

/// [`one_line`] for the HTML part, in an element or in a quoted attribute.
fn escaped_line(text: &str) -> String {
    one_line(text)
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

/// The test mail (SV-11.4).
pub struct TestMail;

impl MailKind for TestMail {
    fn name(&self) -> &'static str {
        "test"
    }

    fn subject(&self) -> String {
        "Test email from DBTableSketch".to_owned()
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        vec![Paragraph::Text(
            "This is a test email from your DBTableSketch server. Sending email works.".to_owned(),
        )]
    }
}

/// The link to set a new password (AC-05.3). It does not greet the person by name: anybody can sign
/// up with an address that is not theirs, and could send its owner any text as a name.
pub struct PasswordResetMail {
    /// The link with its token.
    pub reset_link: String,
}

impl MailKind for PasswordResetMail {
    fn name(&self) -> &'static str {
        "password_reset"
    }

    fn subject(&self) -> String {
        "Reset your DBTableSketch password".to_owned()
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        vec![
            Paragraph::Text(
                "Somebody asked to reset the password of your DBTableSketch account.".to_owned(),
            ),
            Paragraph::Link {
                introduction: "To set a new password, open this link:".to_owned(),
                address: self.reset_link.clone(),
            },
            Paragraph::Text("The link works once and for 1 hour.".to_owned()),
            Paragraph::Text(
                "If you did not ask for this, ignore this email. Your password stays the same."
                    .to_owned(),
            ),
        ]
    }
}

/// The answer to a reset of an account without a password (AC-05.3): there is nothing to reset, and no
/// link. Like the reset it names nobody.
pub struct NoPasswordMail {
    /// The name the instance admin gave the sign-in provider.
    pub provider_name: String,
    /// Whether a password would sign the person in. Otherwise the admin has turned that off (TM-08.8), and
    /// the account can have one.
    pub takes_password: bool,
}

impl MailKind for NoPasswordMail {
    fn name(&self) -> &'static str {
        "no_password"
    }

    fn subject(&self) -> String {
        if self.takes_password {
            "Your DBTableSketch account has no password".to_owned()
        } else {
            "Sign in to DBTableSketch without a password".to_owned()
        }
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let reason = if self.takes_password {
            "Your account has no password."
        } else {
            "Nobody signs in to your account with a password at the moment."
        };
        vec![
            Paragraph::Text(
                "Somebody asked to reset the password of your DBTableSketch account.".to_owned(),
            ),
            Paragraph::Text(format!(
                "{reason} To sign in, choose \"Continue with {}\" on the \
                 sign-in page.",
                self.provider_name
            )),
            Paragraph::Text("If you did not ask for this, ignore this email.".to_owned()),
        ]
    }
}

/// The link to confirm an account's address (AC-06.1). Like the reset it names nobody: the address can
/// be a stranger's.
pub struct EmailConfirmationMail {
    /// The link with its token.
    pub confirmation_link: String,
}

impl MailKind for EmailConfirmationMail {
    fn name(&self) -> &'static str {
        "email_confirmation"
    }

    fn subject(&self) -> String {
        "Confirm your email address for DBTableSketch".to_owned()
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        vec![
            Paragraph::Text("A DBTableSketch account uses this email address.".to_owned()),
            Paragraph::Link {
                introduction: "To confirm that it is yours, sign in and open this link:".to_owned(),
                address: self.confirmation_link.clone(),
            },
            Paragraph::Text("The link works once and for 24 hours.".to_owned()),
            Paragraph::Text(
                "If this is not your account, ignore this email. The address stays unconfirmed."
                    .to_owned(),
            ),
        ]
    }
}

/// A change of an account's security that its person always hears of (AC-06.7).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AccountChange {
    /// The person changed the password in the settings.
    PasswordChanged,
    /// A new password was set with the link of a mail.
    PasswordReset,
    /// The account got another address. The notice goes to the earlier one.
    EmailChanged,
    /// The account was connected to the organization's sign-in provider.
    ProviderConnected,
    /// That connection was ended.
    ProviderDisconnected,
    /// An API token was made that acts for the account (AP-01.7).
    ApiTokenCreated,
}

/// The notice of such a change. It holds no token, and does not name the new address: whoever reads
/// the earlier one may not be its owner.
pub struct SecurityNoticeMail {
    /// What happened.
    pub change: AccountChange,
    /// The server's public URL, which names it.
    pub instance_address: String,
}

impl MailKind for SecurityNoticeMail {
    fn name(&self) -> &'static str {
        "security_notice"
    }

    fn subject(&self) -> String {
        match self.change {
            AccountChange::PasswordChanged => "Your DBTableSketch password was changed",
            AccountChange::PasswordReset => "Your DBTableSketch password was reset",
            AccountChange::EmailChanged => "Your DBTableSketch email address was changed",
            AccountChange::ProviderConnected => {
                "Your DBTableSketch account was connected to a sign-in provider"
            }
            AccountChange::ProviderDisconnected => {
                "Your DBTableSketch account was disconnected from the sign-in provider"
            }
            AccountChange::ApiTokenCreated => {
                "An API token was made for your DBTableSketch account"
            }
        }
        .to_owned()
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let what_happened = match self.change {
            AccountChange::PasswordChanged => {
                "The password of your DBTableSketch account was changed in its settings."
            }
            AccountChange::PasswordReset => {
                "The password of your DBTableSketch account was reset with a link sent to this \
                 email address. The account was signed out everywhere."
            }
            AccountChange::EmailChanged => {
                "Your DBTableSketch account now uses another email address. This one no longer \
                 signs in to it."
            }
            AccountChange::ProviderConnected => {
                "Your DBTableSketch account was connected to the sign-in provider of this server. \
                 Whoever connected it can now sign in to the account there."
            }
            AccountChange::ProviderDisconnected => {
                "Your DBTableSketch account was disconnected from the sign-in provider of this \
                 server. Nobody can sign in to the account there any more."
            }
            AccountChange::ApiTokenCreated => {
                "An API token was made for your DBTableSketch account. A program that has the token \
                 uses this server in your name, until the token expires or is revoked."
            }
        };
        vec![
            Paragraph::Text(what_happened.to_owned()),
            Paragraph::Link {
                introduction: "The account is on this server:".to_owned(),
                address: self.instance_address.clone(),
            },
            Paragraph::Text(
                "If this was you, there is nothing to do. If not, tell the admin of the server."
                    .to_owned(),
            ),
        ]
    }
}

/// An invitation to a team (TM-09.3).
pub struct TeamInvitationMail {
    /// The name of the person who invited.
    pub inviter_name: String,
    /// The team's name.
    pub team_name: String,
    /// The role the invitation gives.
    pub role: TeamRole,
    /// When the link stops working.
    pub expires_at: OffsetDateTime,
    /// The link with its token.
    pub link: String,
}

impl MailKind for TeamInvitationMail {
    fn name(&self) -> &'static str {
        "team_invitation"
    }

    fn subject(&self) -> String {
        format!("{} invited you to {}", self.inviter_name, self.team_name)
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let role = readable_role(self.role);
        let invitation = format!(
            "{} invited you to the team {} on DBTableSketch, as {role}.",
            self.inviter_name, self.team_name
        );
        invitation_paragraphs(invitation, &self.link, self.expires_at)
    }
}

/// An invitation to a diagram (TM-09.3). A guest never reads the name of the diagram's team
/// (TM-06.3), so it has no place here.
pub struct DiagramInvitationMail {
    /// The name of the person who invited.
    pub inviter_name: String,
    /// The diagram's name.
    pub diagram_name: String,
    /// The level the invitation gives.
    pub level: AccessLevel,
    /// When the link stops working.
    pub expires_at: OffsetDateTime,
    /// The link with its token.
    pub link: String,
}

impl MailKind for DiagramInvitationMail {
    fn name(&self) -> &'static str {
        "diagram_invitation"
    }

    fn subject(&self) -> String {
        format!("{} invited you to {}", self.inviter_name, self.diagram_name)
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let right = match self.level {
            AccessLevel::View => "view",
            AccessLevel::Comment => "view and comment on",
            AccessLevel::Edit => "edit",
            AccessLevel::Admin => "edit and manage access to",
        };
        let invitation = format!(
            "{} invited you to {right} the diagram {} on DBTableSketch.",
            self.inviter_name, self.diagram_name
        );
        invitation_paragraphs(invitation, &self.link, self.expires_at)
    }
}

/// An invitation to make an account on the instance (SV-10.2, TM-09.3).
pub struct InstanceInvitationMail {
    /// The name of the person who invited.
    pub inviter_name: String,
    /// When the link stops working.
    pub expires_at: OffsetDateTime,
    /// The link with its token.
    pub link: String,
}

impl MailKind for InstanceInvitationMail {
    fn name(&self) -> &'static str {
        "instance_invitation"
    }

    fn subject(&self) -> String {
        format!("{} invited you to DBTableSketch", self.inviter_name)
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let invitation = format!(
            "{} invited you to DBTableSketch, as a member of the server.",
            self.inviter_name
        );
        invitation_paragraphs(invitation, &self.link, self.expires_at)
    }
}

/// What the mail of every invitation says. It is the same whether or not the address has an account.
fn invitation_paragraphs(
    invitation: String,
    link: &str,
    expires_at: OffsetDateTime,
) -> Vec<Paragraph> {
    vec![
        Paragraph::Text(invitation),
        Paragraph::Link {
            introduction: "To accept the invitation, open this link:".to_owned(),
            address: link.to_owned(),
        },
        Paragraph::Text(format!(
            "The link works once, for this email address, until {}.",
            readable_time(expires_at)
        )),
        Paragraph::Text("If you did not expect this invitation, ignore this email.".to_owned()),
    ]
}

/// A person got access to a diagram (AC-06.3). A guest can read it, so it does not name the diagram's
/// team (TM-06.3).
pub struct DiagramSharedMail {
    /// The name of the person who gave it.
    pub actor_name: String,
    /// The diagram's name.
    pub diagram_name: String,
    /// The level the reader has.
    pub level: AccessLevel,
    /// Where the diagram opens.
    pub diagram_link: String,
    /// How the reader turns this kind off.
    pub unsubscribe_links: UnsubscribeLinks,
}

impl MailKind for DiagramSharedMail {
    fn name(&self) -> &'static str {
        "diagram_shared"
    }

    fn subject(&self) -> String {
        format!("{} shared {} with you", self.actor_name, self.diagram_name)
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        vec![
            Paragraph::Text(format!(
                "{} gave you access to the diagram {} on DBTableSketch. You can {}.",
                self.actor_name,
                self.diagram_name,
                readable_level(self.level)
            )),
            Paragraph::Link {
                introduction: "To open the diagram:".to_owned(),
                address: self.diagram_link.clone(),
            },
        ]
    }

    fn unsubscribe_links(&self) -> Option<&UnsubscribeLinks> {
        Some(&self.unsubscribe_links)
    }
}

/// What somebody joined with an invitation, and what they are there.
pub enum JoinedPlace {
    /// A team.
    Team {
        /// The team's name.
        team_name: String,
        /// Their role.
        role: TeamRole,
    },
    /// A diagram.
    Diagram {
        /// The diagram's name.
        diagram_name: String,
        /// Their level.
        level: AccessLevel,
    },
}

/// Somebody accepted the reader's invitation (AC-06.3).
pub struct InvitationAcceptedMail {
    /// The name of the person who accepted.
    pub actor_name: String,
    /// What the invitation was to.
    pub joined_place: JoinedPlace,
    /// Where the team or the diagram opens.
    pub place_link: String,
    /// How the reader turns this kind off.
    pub unsubscribe_links: UnsubscribeLinks,
}

impl MailKind for InvitationAcceptedMail {
    fn name(&self) -> &'static str {
        "invitation_accepted"
    }

    fn subject(&self) -> String {
        let place_name = match &self.joined_place {
            JoinedPlace::Team { team_name, .. } => team_name,
            JoinedPlace::Diagram { diagram_name, .. } => diagram_name,
        };
        format!(
            "{} accepted your invitation to {place_name}",
            self.actor_name
        )
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let (what_happened, introduction) = match &self.joined_place {
            JoinedPlace::Team { team_name, role } => (
                format!(
                    "{} accepted your invitation to the team {team_name} on DBTableSketch and is \
                     {} there now.",
                    self.actor_name,
                    readable_role(*role)
                ),
                "To open the team:",
            ),
            JoinedPlace::Diagram {
                diagram_name,
                level,
            } => (
                format!(
                    "{} accepted your invitation to the diagram {diagram_name} on DBTableSketch \
                     and can {} now.",
                    self.actor_name,
                    readable_level(*level)
                ),
                "To open the diagram:",
            ),
        };
        vec![
            Paragraph::Text(what_happened),
            Paragraph::Link {
                introduction: introduction.to_owned(),
                address: self.place_link.clone(),
            },
        ]
    }

    fn unsubscribe_links(&self) -> Option<&UnsubscribeLinks> {
        Some(&self.unsubscribe_links)
    }
}

/// Somebody mentioned the reader in a discussion (DS-09.5). It says nothing of the message or of what
/// the discussion is about.
pub struct DiscussionMentionMail {
    /// The name of the person who wrote.
    pub actor_name: String,
    /// The diagram's name.
    pub diagram_name: String,
    /// Where the diagram opens with the discussion.
    pub discussion_link: String,
    /// How the reader turns this kind off.
    pub unsubscribe_links: UnsubscribeLinks,
}

impl MailKind for DiscussionMentionMail {
    fn name(&self) -> &'static str {
        "discussion_mention"
    }

    fn subject(&self) -> String {
        format!("{} mentioned you in {}", self.actor_name, self.diagram_name)
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        discussion_paragraphs(
            format!(
                "{} mentioned you in a discussion of the diagram {} on DBTableSketch.",
                self.actor_name, self.diagram_name
            ),
            &self.discussion_link,
        )
    }

    fn unsubscribe_links(&self) -> Option<&UnsubscribeLinks> {
        Some(&self.unsubscribe_links)
    }
}

/// Somebody wrote in a discussion the reader takes part in, or in any of a personal diagram of theirs
/// (DS-09.5). It says as little as [`DiscussionMentionMail`].
pub struct DiscussionReplyMail {
    /// The name of the person who wrote.
    pub actor_name: String,
    /// The diagram's name.
    pub diagram_name: String,
    /// Where the diagram opens with the discussion.
    pub discussion_link: String,
    /// How the reader turns this kind off.
    pub unsubscribe_links: UnsubscribeLinks,
}

impl MailKind for DiscussionReplyMail {
    fn name(&self) -> &'static str {
        "discussion_reply"
    }

    fn subject(&self) -> String {
        format!(
            "{} wrote in a discussion of {}",
            self.actor_name, self.diagram_name
        )
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        let mut paragraphs = discussion_paragraphs(
            format!(
                "{} wrote in a discussion of the diagram {} on DBTableSketch.",
                self.actor_name, self.diagram_name
            ),
            &self.discussion_link,
        );
        paragraphs.push(Paragraph::Text(
            "You get this email because you take part in the discussion or own the diagram. \
             Until you have read it, no other one comes about new messages there, unless somebody \
             mentions you."
                .to_owned(),
        ));
        paragraphs
    }

    fn unsubscribe_links(&self) -> Option<&UnsubscribeLinks> {
        Some(&self.unsubscribe_links)
    }
}

/// What happened in a discussion, and the link to it.
fn discussion_paragraphs(what_happened: String, discussion_link: &str) -> Vec<Paragraph> {
    vec![
        Paragraph::Text(what_happened),
        Paragraph::Link {
            introduction: "To open the discussion:".to_owned(),
            address: discussion_link.to_owned(),
        },
    ]
}

/// A role in a team as a mail says it.
fn readable_role(role: TeamRole) -> &'static str {
    match role {
        TeamRole::Member => "a member",
        TeamRole::Admin => "an admin",
        TeamRole::Owner => "an owner",
    }
}

/// What somebody with this level can do with a diagram that was just named.
fn readable_level(level: AccessLevel) -> &'static str {
    match level {
        AccessLevel::View => "view it",
        AccessLevel::Comment => "view and comment on it",
        AccessLevel::Edit => "edit it",
        AccessLevel::Admin => "edit it and manage access to it",
    }
}

/// A time as a mail says it, such as `20 December 2026, 09:30 UTC`: a mail does not know where its
/// reader is.
fn readable_time(time: OffsetDateTime) -> String {
    let time = time.to_offset(UtcOffset::UTC);
    format!(
        "{} {} {}, {:02}:{:02} UTC",
        time.day(),
        time.month(),
        time.year(),
        time.hour(),
        time.minute()
    )
}

/// One mail of every kind, for the tests: `chosen_text` stands wherever a person chose the text, and
/// at the end of each address. A new kind gets its line here.
pub fn example_of_every_kind(chosen_text: &str) -> Vec<Box<dyn MailKind>> {
    let unsubscribe_links = UnsubscribeLinks {
        page_link: format!("https://diagrams.example.com/unsubscribe#{chosen_text}"),
        one_click_address: Some(format!(
            "https://diagrams.example.com/api/unsubscribe/{chosen_text}"
        )),
    };
    vec![
        Box::new(TestMail),
        Box::new(PasswordResetMail {
            reset_link: format!("https://diagrams.example.com/reset-password#{chosen_text}"),
        }),
        Box::new(NoPasswordMail {
            provider_name: chosen_text.to_owned(),
            takes_password: true,
        }),
        Box::new(EmailConfirmationMail {
            confirmation_link: format!("https://diagrams.example.com/confirm-email#{chosen_text}"),
        }),
        Box::new(SecurityNoticeMail {
            change: AccountChange::PasswordChanged,
            instance_address: format!("https://diagrams.example.com/{chosen_text}"),
        }),
        Box::new(TeamInvitationMail {
            inviter_name: chosen_text.to_owned(),
            team_name: chosen_text.to_owned(),
            role: TeamRole::Member,
            expires_at: OffsetDateTime::UNIX_EPOCH,
            link: format!("https://diagrams.example.com/invite#{chosen_text}"),
        }),
        Box::new(DiagramInvitationMail {
            inviter_name: chosen_text.to_owned(),
            diagram_name: chosen_text.to_owned(),
            level: AccessLevel::Comment,
            expires_at: OffsetDateTime::UNIX_EPOCH,
            link: format!("https://diagrams.example.com/invite#{chosen_text}"),
        }),
        Box::new(InstanceInvitationMail {
            inviter_name: chosen_text.to_owned(),
            expires_at: OffsetDateTime::UNIX_EPOCH,
            link: format!("https://diagrams.example.com/invite#{chosen_text}"),
        }),
        Box::new(DiagramSharedMail {
            actor_name: chosen_text.to_owned(),
            diagram_name: chosen_text.to_owned(),
            level: AccessLevel::Edit,
            diagram_link: format!("https://diagrams.example.com/d/{chosen_text}"),
            unsubscribe_links: unsubscribe_links.clone(),
        }),
        Box::new(InvitationAcceptedMail {
            actor_name: chosen_text.to_owned(),
            joined_place: JoinedPlace::Team {
                team_name: chosen_text.to_owned(),
                role: TeamRole::Member,
            },
            place_link: format!("https://diagrams.example.com/settings/teams/{chosen_text}"),
            unsubscribe_links: unsubscribe_links.clone(),
        }),
        Box::new(DiscussionMentionMail {
            actor_name: chosen_text.to_owned(),
            diagram_name: chosen_text.to_owned(),
            discussion_link: format!("https://diagrams.example.com/d/{chosen_text}"),
            unsubscribe_links: unsubscribe_links.clone(),
        }),
        Box::new(DiscussionReplyMail {
            actor_name: chosen_text.to_owned(),
            diagram_name: chosen_text.to_owned(),
            discussion_link: format!("https://diagrams.example.com/d/{chosen_text}"),
            unsubscribe_links,
        }),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: SV-11.7
    #[test]
    fn sv_11_7_every_kind_of_mail_has_an_example_and_a_name_of_its_own() {
        let kind_count = include_str!("mail_text.rs")
            .matches(concat!("impl MailKind", " for "))
            .count();
        let mut names: Vec<_> = example_of_every_kind("Ada")
            .iter()
            .map(|kind| kind.name())
            .collect();
        assert_eq!(names.len(), kind_count, "a kind has no example");
        names.sort_unstable();
        names.dedup();
        assert_eq!(names.len(), kind_count, "two kinds share a name");
    }

    // AC: TM-09.3
    #[test]
    fn tm_09_3_a_time_is_said_in_utc() {
        let time = OffsetDateTime::UNIX_EPOCH + time::Duration::minutes(65);
        let offset = UtcOffset::from_hms(-5, 0, 0).expect("the offset exists");
        assert_eq!(
            readable_time(time.to_offset(offset)),
            "1 January 1970, 01:05 UTC"
        );
    }

    // AC: SV-11.7
    #[test]
    fn sv_11_7_a_text_is_put_on_one_line() {
        assert_eq!(
            one_line(" Ada\r\nBcc: b@example.com\u{2028}\u{85}\0Lovelace\t"),
            "Ada Bcc: b@example.com Lovelace"
        );
        assert_eq!(one_line("\r\n"), "");
    }
}
