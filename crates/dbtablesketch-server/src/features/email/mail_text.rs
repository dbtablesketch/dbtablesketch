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
        let paragraphs = kind.paragraphs();
        let texts: Vec<_> = paragraphs.iter().map(Paragraph::to_text).collect();
        let htmls: Vec<_> = paragraphs.iter().map(Paragraph::to_html).collect();
        Self {
            kind_name: kind.name(),
            recipient_address,
            subject: one_line(&kind.subject()),
            text: texts.join("\n"),
            html: htmls.concat(),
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
        let role = match self.role {
            TeamRole::Member => "a member",
            TeamRole::Admin => "an admin",
            TeamRole::Owner => "an owner",
        };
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
    vec![
        Box::new(TestMail),
        Box::new(PasswordResetMail {
            reset_link: format!("https://diagrams.example.com/reset-password#{chosen_text}"),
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
