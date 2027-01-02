//! The mail sender the binary runs with: SMTP over `lettre` (SV-11.4, SV-11.5). One connection per
//! mail, inside [`SEND_TIME_LIMIT`]. `starttls` and `tls` always check the certificate, and before
//! TLS is up neither the username nor a mail is sent.
//!
//! The connection's steps are taken one by one here, rather than through `lettre`'s transport, so
//! that a failure names its step.

use std::error::Error;
use std::io;
use std::time::Duration;

use async_trait::async_trait;
use lettre::message::header::{HeaderName, HeaderValue};
use lettre::message::{Mailbox, MultiPart};
use lettre::transport::smtp::Error as SmtpError;
use lettre::transport::smtp::authentication::{Credentials, DEFAULT_MECHANISMS, Mechanism};
use lettre::transport::smtp::client::{
    AsyncSmtpConnection, Certificate, CertificateStore, TlsParameters,
};
use lettre::transport::smtp::commands::Auth;
use lettre::transport::smtp::extension::ClientId;
use lettre::{Address, Message};
use rustls::CertificateError;
use uuid::Uuid;

use crate::features::email::mail_sender::{Mail, MailSender, SendFailure, SendProblem, SendStep};
use crate::features::email::settings::{EmailSettings, SmtpSecurity};

/// How long sending one mail may take in all, from the name lookup to the server's last reply.
pub const SEND_TIME_LIMIT: Duration = Duration::from_secs(10);

/// How long the goodbye may take once the mail server has taken the mail.
const GOODBYE_TIME_LIMIT: Duration = Duration::from_secs(1);

/// The longest reply shown, in characters.
const REPLY_MAX_CHARACTERS: usize = 300;

/// SMTP as a [`MailSender`].
pub struct SmtpSender {
    time_limit: Duration,
    /// The only authority to trust, `None` for those of the operating system.
    only_authority: Option<Certificate>,
}

impl Default for SmtpSender {
    fn default() -> Self {
        Self {
            time_limit: SEND_TIME_LIMIT,
            only_authority: None,
        }
    }
}

impl SmtpSender {
    /// The same sender trusting one authority in place of the operating system's, so a test can
    /// make its own certificates. Code, never a setting.
    pub fn trusting_only(self, authority: Certificate) -> Self {
        Self {
            only_authority: Some(authority),
            ..self
        }
    }

    /// The same sender with another time limit, so a test of the limit does not wait 10 seconds.
    pub fn with_time_limit(self, time_limit: Duration) -> Self {
        Self { time_limit, ..self }
    }

    /// How long sending one mail may take.
    pub fn time_limit(&self) -> Duration {
        self.time_limit
    }

    /// Takes every step up to the server's reply to the mail. `step` is the one it is at.
    async fn deliver(
        &self,
        settings: &EmailSettings,
        message: &Message,
        step: &mut SendStep,
    ) -> Result<AsyncSmtpConnection, SendFailure> {
        let server = &settings.server;
        let client_name = client_name(message);
        let tls_parameters = match server.security {
            SmtpSecurity::Unprotected => None,
            SmtpSecurity::Starttls | SmtpSecurity::Tls => {
                Some(self.tls_parameters(server.host.clone()).await?)
            }
        };
        let (tls_from_the_start, tls_after_greeting) = match server.security {
            SmtpSecurity::Tls => (tls_parameters, None),
            SmtpSecurity::Starttls | SmtpSecurity::Unprotected => (None, tls_parameters),
        };

        let mut connection = AsyncSmtpConnection::connect_tokio1(
            (server.host.as_str(), server.port),
            None,
            &client_name,
            tls_from_the_start,
            None,
        )
        .await
        .map_err(|error| failure_of(SendStep::Connect, &error, settings))?;

        if let Some(tls_parameters) = tls_after_greeting {
            *step = SendStep::Tls;
            if !connection.can_starttls() {
                return Err(SendFailure::new(*step, SendProblem::NoStarttls));
            }
            connection
                .starttls(tls_parameters, &client_name)
                .await
                .map_err(|error| failure_of(*step, &error, settings))?;
        }

        if let Some(credentials) = credentials_of(settings) {
            *step = SendStep::SignIn;
            connection
                .auth(DEFAULT_MECHANISMS, &credentials)
                .await
                .map_err(|error| failure_of(*step, &error, settings))?;
        }

        *step = SendStep::Send;
        connection
            .send(message.envelope(), &message.formatted())
            .await
            .map_err(|error| failure_of(*step, &error, settings))?;
        Ok(connection)
    }

    /// What a TLS connection to the host checks. Reading the operating system's authorities reads
    /// files, so it runs beside the requests.
    async fn tls_parameters(&self, host: String) -> Result<TlsParameters, SendFailure> {
        let mut builder = TlsParameters::builder(host);
        if let Some(authority) = &self.only_authority {
            builder = builder
                .certificate_store(CertificateStore::None)
                .add_root_certificate(authority.clone());
        }
        tokio::task::spawn_blocking(move || builder.build())
            .await
            .ok()
            .and_then(Result::ok)
            .ok_or(SendFailure::new(SendStep::Tls, SendProblem::TlsFailed))
    }
}

#[async_trait]
impl MailSender for SmtpSender {
    async fn send(&self, settings: &EmailSettings, mail: &Mail) -> Result<(), SendFailure> {
        // The settings refuse this already; here nothing can get around it (SV-11.5).
        if settings.is_sign_in_insecure() {
            return Err(SendFailure::new(
                SendStep::SignIn,
                SendProblem::InsecureSignIn,
            ));
        }
        let message = message_of(settings, mail).ok_or(SendFailure::new(
            SendStep::Send,
            SendProblem::UnusableAddress,
        ))?;
        let mut step = SendStep::Connect;
        let delivery = self.deliver(settings, &message, &mut step);
        let outcome = tokio::time::timeout(self.time_limit, delivery).await;
        let mut connection =
            outcome.map_err(|_| SendFailure::new(step, SendProblem::TimedOut))??;
        // The server has the mail: a goodbye that fails must not make it a mail to send again.
        let _ = tokio::time::timeout(GOODBYE_TIME_LIMIT, connection.quit()).await;
        Ok(())
    }
}

/// The username and the password, `None` for a server without signing in.
fn credentials_of(settings: &EmailSettings) -> Option<Credentials> {
    let password = settings.password.as_ref()?;
    (!settings.username.is_empty())
        .then(|| Credentials::new(settings.username.clone(), password.value().to_owned()))
}

/// The mail as it is sent, `None` when an address cannot be used.
fn message_of(settings: &EmailSettings, mail: &Mail) -> Option<Message> {
    let sender_address: Address = settings.sender_address.parse().ok()?;
    let recipient_address: Address = mail.recipient_address.parse().ok()?;
    let sender_name = Some(settings.sender_name.clone()).filter(|name| !name.is_empty());
    let message_id = format!("<{}@{}>", Uuid::now_v7(), sender_address.domain());
    let mut message = Message::builder()
        .from(Mailbox::new(sender_name, sender_address))
        .to(Mailbox::new(None, recipient_address))
        .subject(mail.subject.clone())
        .message_id(Some(message_id));
    if let Some(address) = &mail.one_click_unsubscribe_address {
        let unsubscribe_headers = [
            ("List-Unsubscribe", format!("<{address}>")),
            (
                "List-Unsubscribe-Post",
                "List-Unsubscribe=One-Click".to_owned(),
            ),
        ];
        for (name, value) in unsubscribe_headers {
            let name = HeaderName::new_from_ascii_str(name);
            message = message.raw_header(HeaderValue::new(name, value));
        }
    }
    message
        .multipart(MultiPart::alternative_plain_html(
            mail.text.clone(),
            mail.html.clone(),
        ))
        .ok()
}

/// How this server introduces itself: with the sender's domain, since some mail servers refuse the
/// address of the local machine.
fn client_name(message: &Message) -> ClientId {
    message
        .envelope()
        .from()
        .map(Address::domain)
        .filter(|domain| domain.is_ascii())
        .map_or_else(ClientId::default, |domain| {
            ClientId::Domain(domain.to_owned())
        })
}

/// The failure an error of `lettre` stands for.
fn failure_of(step: SendStep, error: &SmtpError, settings: &EmailSettings) -> SendFailure {
    if let Some(code) = error.status() {
        let problem = if error.is_permanent() {
            SendProblem::RefusedForGood
        } else {
            SendProblem::RefusedForNow
        };
        let reply_text = error.source().map(ToString::to_string).unwrap_or_default();
        return SendFailure {
            step,
            problem,
            reply: Some(shown_reply(&code.to_string(), &reply_text, settings)),
        };
    }
    if let Some(problem) = tls_problem(error) {
        return SendFailure::new(SendStep::Tls, problem);
    }
    let problem = match step {
        _ if error.is_response() => SendProblem::UnexpectedAnswer,
        SendStep::SignIn if error.is_client() => SendProblem::NoSignInMethod,
        SendStep::Send if error.is_client() => SendProblem::UnusableAddress,
        SendStep::Connect => SendProblem::Unreachable,
        SendStep::Tls | SendStep::SignIn | SendStep::Send => SendProblem::UnexpectedAnswer,
    };
    SendFailure::new(step, problem)
}

/// Why TLS did not start, `None` for an error of another kind. `lettre` wraps an error of the
/// handshake in two of its own, and one of the connection below it in one.
fn tls_problem(error: &SmtpError) -> Option<SendProblem> {
    let handshake_error = error.source()?.downcast_ref::<SmtpError>()?;
    let tls_error = handshake_error
        .source()
        .and_then(|source| source.downcast_ref::<io::Error>())
        .and_then(io::Error::get_ref)
        .and_then(|cause| cause.downcast_ref::<rustls::Error>());
    let Some(rustls::Error::InvalidCertificate(certificate_error)) = tls_error else {
        return Some(SendProblem::TlsFailed);
    };
    Some(match certificate_error {
        CertificateError::UnknownIssuer => SendProblem::UnknownAuthority,
        CertificateError::NotValidForName | CertificateError::NotValidForNameContext { .. } => {
            SendProblem::OtherHostName
        }
        _ => SendProblem::InvalidCertificate,
    })
}

/// The mail server's reply as one short line of text. When it repeats the password, only its code
/// is left.
fn shown_reply(code: &str, reply_text: &str, settings: &EmailSettings) -> String {
    let without_controls = reply_text.replace(char::is_control, " ");
    let words: Vec<&str> = without_controls.split_whitespace().collect();
    if words.is_empty() || repeats_password(&words.concat(), settings) {
        return code.to_owned();
    }
    let reply = format!("{code} {}", words.join(" "));
    if reply.chars().count() <= REPLY_MAX_CHARACTERS {
        return reply;
    }
    let start: String = reply.chars().take(REPLY_MAX_CHARACTERS).collect();
    format!("{start}...")
}

/// Whether the text, which has no white space, holds the password as it is or in a form it is sent
/// in.
fn repeats_password(text: &str, settings: &EmailSettings) -> bool {
    let Some(credentials) = credentials_of(settings) else {
        return false;
    };
    let password = settings
        .password
        .as_ref()
        .map(|password| password.value().split_whitespace().collect::<String>())
        .unwrap_or_default();
    // The Base64 text is the last word of each command.
    let sent_forms = [
        Auth::new(Mechanism::Plain, credentials.clone(), None),
        Auth::new(Mechanism::Login, credentials, Some("Password".to_owned())),
    ]
    .into_iter()
    .filter_map(Result::ok)
    .filter_map(|command| {
        let command_text = command.to_string();
        let encoded = command_text.split_whitespace().last()?;
        Some(encoded.trim_end_matches('=').to_owned())
    });
    let text = text.to_lowercase();
    std::iter::once(password)
        .chain(sent_forms)
        .map(|form| form.to_lowercase())
        .any(|form| !form.is_empty() && text.contains(&form))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::SecretSetting;
    use crate::features::email::settings::SmtpServer;

    /// The settings with the password "wind chime", which is put together at run time since CodeQL
    /// flags a password written as one literal.
    fn settings_with_password() -> EmailSettings {
        EmailSettings {
            enabled: true,
            server: SmtpServer {
                host: "localhost".to_owned(),
                port: 587,
                security: SmtpSecurity::Starttls,
            },
            username: "diagrams".to_owned(),
            password: Some(SecretSetting::new(["wind", "chime"].join(" "))),
            sender_address: "diagrams@example.com".to_owned(),
            sender_name: String::new(),
        }
    }

    // AC: SV-11.4
    #[test]
    fn sv_11_4_a_reply_is_one_short_line() {
        let settings = settings_with_password();
        assert_eq!(
            shown_reply("550", "5.1.1 No such\r\n\u{1b}[31muser", &settings),
            "550 5.1.1 No such [31muser"
        );
        assert_eq!(shown_reply("421", " \r\n", &settings), "421");
        let long_reply = shown_reply("550", &"é".repeat(5000), &settings);
        assert_eq!(long_reply.chars().count(), REPLY_MAX_CHARACTERS + 3);
    }

    // AC: SV-11.4
    #[test]
    fn sv_11_4_a_reply_that_repeats_the_password_is_only_its_code() {
        let settings = settings_with_password();
        // "wind chime", and "\0diagrams\0wind chime", in Base64.
        for (case, repeated) in [
            ("as it is", "bad password: wind chime"),
            ("in capitals", "BAD PASSWORD: WIND CHIME"),
            ("over two lines", "bad password: wind\r\n chime"),
            ("in Base64", "bad password: d2luZCBjaGltZQ=="),
            ("as AUTH PLAIN", "bad line: AGRpYWdyYW1zAHdpbmQgY2hpbWU="),
        ] {
            let reply = shown_reply("535", repeated, &settings);
            assert!(reply == "535", "the password is shown {case}");
        }
    }
}
