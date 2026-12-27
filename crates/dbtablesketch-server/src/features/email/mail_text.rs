//! What each kind of mail says (SV-11.7). A kind gives its subject and its paragraphs, and the text
//! part and the HTML part are both made from them here, so they always say the same. Names people
//! chose are safe wherever a kind puts them: every line break and control character is taken out and
//! the HTML part escapes them. A mail loads nothing: it has no image, font or style.
//!
//! Every kind is in this file and in [`example_of_every_kind`], which the tests go through.

use super::mail_sender::Mail;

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

/// One mail of every kind, for the tests: `chosen_text` stands wherever a person chose the text, and
/// at the end of each address. A new kind gets its line here.
pub fn example_of_every_kind(chosen_text: &str) -> Vec<Box<dyn MailKind>> {
    vec![
        Box::new(TestMail),
        Box::new(PasswordResetMail {
            reset_link: format!("https://diagrams.example.com/reset-password#{chosen_text}"),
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
