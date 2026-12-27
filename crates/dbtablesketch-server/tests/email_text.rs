//! What mails say (SV-11.7), over every kind of mail and one of the test's own that puts a name
//! people chose everywhere, each sent to the fake mail server. A kind that is added to
//! `example_of_every_kind` is tested here without a new test.

mod common;

use dbtablesketch_server::features::email::mail_sender::{Mail, MailSender};
use dbtablesketch_server::features::email::mail_text::{
    MailKind, Paragraph, example_of_every_kind,
};
use dbtablesketch_server::features::email::settings::{EmailSettings, SmtpSecurity, SmtpServer};

use common::fake_smtp_server::{FakeSmtpServer, FakeSmtpServerPlan};

const RECIPIENT: &str = "ada@example.com";

/// Names that try to add a header, a recipient, a second message, an element or an attribute.
const HOSTILE_NAMES: [&str; 6] = [
    "Ada\r\nBcc: other@example.com",
    "Ada\nTo: other@example.com\n\n<b>Another text</b>",
    "Ada\r\n.\r\nRCPT TO:<other@example.com>\r\nDATA",
    "<img src=\"https://evil.example.com/pixel.png\">",
    "\" onclick='steal()' style=\"background:url(https://evil.example.com)",
    "</p><script>steal()</script>&lt;b&gt;",
];

/// A mail with a name in its subject, its texts and its link.
struct NamesEverywhere(String);

impl MailKind for NamesEverywhere {
    fn name(&self) -> &'static str {
        "names_everywhere"
    }

    fn subject(&self) -> String {
        format!("{} invites you", self.0)
    }

    fn paragraphs(&self) -> Vec<Paragraph> {
        vec![
            Paragraph::Text(self.0.clone()),
            Paragraph::Link {
                introduction: format!("{} shares", self.0),
                address: format!("https://diagrams.example.com/#{}", self.0),
            },
        ]
    }
}

fn kinds_with(name: &str) -> Vec<Box<dyn MailKind>> {
    let mut kinds = example_of_every_kind(name);
    kinds.push(Box::new(NamesEverywhere(name.to_owned())));
    kinds
}

fn settings_for(mail_server: &FakeSmtpServer) -> EmailSettings {
    EmailSettings {
        enabled: true,
        server: SmtpServer {
            host: "localhost".to_owned(),
            port: mail_server.port,
            security: SmtpSecurity::Unprotected,
        },
        username: String::new(),
        password: None,
        sender_address: "diagrams@example.com".to_owned(),
        sender_name: "Diagrams".to_owned(),
    }
}

/// The elements of an HTML part, without their angle brackets, and the text between them.
fn elements_and_text(html: &str) -> (Vec<&str>, String) {
    let mut elements = Vec::new();
    let mut text = String::new();
    let mut rest = html;
    while let Some((before, after)) = rest.split_once('<') {
        let (element, following) = after.split_once('>').expect("an element ends");
        text.push_str(before);
        elements.push(element);
        rest = following;
    }
    text.push_str(rest);
    let text = text
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&amp;", "&");
    (elements, text)
}

fn words(text: &str) -> Vec<&str> {
    text.split_whitespace().collect()
}

/// The names of the headers before the first empty line; a line that starts with white space
/// belongs to the one before.
fn header_names(content: &str) -> Vec<&str> {
    let (headers, _) = content.split_once("\n\n").expect("a mail has a body");
    let mut names: Vec<_> = headers
        .lines()
        .filter(|line| !line.starts_with([' ', '\t']))
        .map(|line| line.split(':').next().unwrap_or_default())
        .collect();
    names.sort_unstable();
    names
}

// AC: SV-11.7
#[test]
fn sv_11_7_both_parts_of_every_mail_say_the_same_and_load_nothing() {
    for name in ["Ada Lovelace", "Zoë & Søn"]
        .into_iter()
        .chain(HOSTILE_NAMES)
    {
        for kind in kinds_with(name) {
            let case = format!("{} with {name:?}", kind.name());
            let mail = Mail::new(RECIPIENT.to_owned(), kind.as_ref());
            let (elements, html_text) = elements_and_text(&mail.html);
            assert!(!words(&mail.text).is_empty(), "{case}");
            assert_eq!(words(&mail.text), words(&html_text), "{case}");
            for element in elements {
                let is_own_link = element
                    .strip_prefix("a href=\"https://diagrams.example.com/")
                    .and_then(|address| address.strip_suffix('"'))
                    .is_some_and(|address| !address.contains('"'));
                assert!(
                    is_own_link || ["p", "/p", "br", "/a"].contains(&element),
                    "{case}: the element {element}"
                );
            }
            assert!(!mail.subject.contains(char::is_control), "{case}");
        }
    }
}

// AC: SV-11.7
#[test]
fn sv_11_7_a_name_is_escaped_in_the_html_part_only() {
    let mail = Mail::new(
        RECIPIENT.to_owned(),
        &NamesEverywhere("<b>Ada</b> & \"Grace\"".to_owned()),
    );
    assert!(mail.text.starts_with("<b>Ada</b> & \"Grace\"\n"));
    assert!(
        mail.html
            .starts_with("<p>&lt;b&gt;Ada&lt;/b&gt; &amp; &quot;Grace&quot;</p>")
    );
}

// AC: SV-11.7, SV-11.8
#[tokio::test]
async fn sv_11_7_no_name_adds_a_header_or_a_recipient_to_any_mail() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .start()
        .await;
    let settings = settings_for(&mail_server);
    let sender = mail_server.trusting_sender();
    let mut sent_count = 0;
    for name in ["Zoë & Søn"].into_iter().chain(HOSTILE_NAMES) {
        for kind in kinds_with(name) {
            let case = format!("{} with {name:?}", kind.name());
            let mail = Mail::new(RECIPIENT.to_owned(), kind.as_ref());
            sender
                .send(&settings, &mail)
                .await
                .unwrap_or_else(|failure| panic!("{case}: {failure:?}"));
            sent_count += 1;
            let received = mail_server.received();
            assert_eq!(received.mails.len(), sent_count, "{case}");
            let arrived = received.mails.last().expect("the mail arrived");
            assert_eq!(arrived.recipients, [RECIPIENT], "{case}");
            assert_eq!(arrived.sender, "diagrams@example.com", "{case}");
            assert_eq!(
                header_names(&arrived.content),
                [
                    "Content-Type",
                    "Date",
                    "From",
                    "MIME-Version",
                    "Message-ID",
                    "Subject",
                    "To"
                ],
                "{case}"
            );
            for (media_type, sent_text) in [("text/plain", &mail.text), ("text/html", &mail.html)] {
                let arrived_text = arrived.part(media_type);
                assert_eq!(arrived_text.trim_end(), sent_text.trim_end(), "{case}");
            }
        }
    }
}

// AC: SV-11.7
#[tokio::test]
async fn sv_11_7_an_address_with_a_line_break_or_a_second_address_is_not_sent_to() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .start()
        .await;
    let settings = settings_for(&mail_server);
    for recipient in [
        "ada@example.com\r\nBcc: other@example.com",
        "ada@example.com, other@example.com",
        "ada@example.com>\r\nRCPT TO:<other@example.com",
    ] {
        for kind in kinds_with("Ada") {
            let mail = Mail::new(recipient.to_owned(), kind.as_ref());
            let failure = mail_server
                .trusting_sender()
                .send(&settings, &mail)
                .await
                .expect_err("the address is refused");
            assert!(failure.is_permanent(), "{recipient:?}");
        }
    }
    assert_eq!(mail_server.received().connection_count, 0);
}
