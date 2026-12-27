//! The port mails are sent through (SV-11.4): one mail to one person, with given settings. What can
//! go wrong says the step it happened in, so that an admin knows which setting to change.

use async_trait::async_trait;

use super::settings::EmailSettings;

/// A mail to one person, made by [`Mail::new`](super::mail_text) from its kind. Not `Debug`: a
/// mail's text never reaches a log line.
#[non_exhaustive]
pub struct Mail {
    /// The name of its kind, the only thing of a mail that a log line may say.
    pub kind_name: &'static str,
    /// The address it goes to.
    pub recipient_address: String,
    /// The subject.
    pub subject: String,
    /// The text part.
    pub text: String,
    /// The HTML part, with the same content.
    pub html: String,
    /// The HTTPS address a mail service asks to stop this kind of mail (RFC 8058), for a mail its
    /// reader can turn off.
    pub one_click_unsubscribe_address: Option<String>,
}

/// A step of sending a mail, in the order they happen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SendStep {
    /// Reaching the mail server, up to its greeting.
    Connect,
    /// Changing to TLS and checking the certificate.
    Tls,
    /// Signing in with the username and the password.
    SignIn,
    /// Handing over the mail.
    Send,
}

impl SendStep {
    /// The name the API answers with.
    pub fn name(self) -> &'static str {
        match self {
            Self::Connect => "connect",
            Self::Tls => "tls",
            Self::SignIn => "sign_in",
            Self::Send => "send",
        }
    }
}

/// Why a step failed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SendProblem {
    /// Nothing answers at this host and port.
    Unreachable,
    /// The time for one mail was over.
    TimedOut,
    /// The connection ended early, or what came was not SMTP.
    UnexpectedAnswer,
    /// The server offers no STARTTLS, so nothing was sent.
    NoStarttls,
    /// The certificate is not signed by an authority this server trusts.
    UnknownAuthority,
    /// The certificate is for another host name.
    OtherHostName,
    /// The certificate cannot be used for another reason, such as its date.
    InvalidCertificate,
    /// TLS could not start.
    TlsFailed,
    /// The settings would send the username without protection (SV-11.5).
    InsecureSignIn,
    /// The server offers no way to sign in that this server knows.
    NoSignInMethod,
    /// The recipient's or the sender's address cannot be used with this server.
    UnusableAddress,
    /// The server refused with a 4xx reply: it may take the mail later.
    RefusedForNow,
    /// The server refused with a 5xx reply: trying again does not help.
    RefusedForGood,
}

/// A mail that was not sent.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SendFailure {
    /// The step that failed.
    pub step: SendStep,
    /// Why.
    pub problem: SendProblem,
    /// The mail server's reply when it refused: one short line that never holds the password.
    pub reply: Option<String>,
}

impl SendFailure {
    /// A failure without a reply.
    pub fn new(step: SendStep, problem: SendProblem) -> Self {
        Self {
            step,
            problem,
            reply: None,
        }
    }

    /// Whether the same mail would fail again however often it is tried (SV-11.6).
    pub fn is_permanent(&self) -> bool {
        matches!(
            self.problem,
            SendProblem::RefusedForGood | SendProblem::UnusableAddress
        )
    }

    /// What went wrong, for the admin.
    pub fn message(&self) -> &'static str {
        match self.problem {
            SendProblem::Unreachable => {
                "The mail server could not be reached. Check the host and the port."
            }
            SendProblem::TimedOut => "The mail server did not answer in time.",
            SendProblem::UnexpectedAnswer => {
                "The mail server ended the connection or gave an answer that is not SMTP. Check the port and the security."
            }
            SendProblem::NoStarttls => {
                "The mail server offers no STARTTLS, so nothing was sent. Check the port and the security."
            }
            SendProblem::UnknownAuthority => {
                "The mail server's certificate is not signed by an authority this server trusts."
            }
            SendProblem::OtherHostName => "The mail server's certificate is for another host name.",
            SendProblem::InvalidCertificate => "The mail server's certificate is not valid.",
            SendProblem::TlsFailed => {
                "TLS could not start with the mail server. Check the port and the security."
            }
            SendProblem::InsecureSignIn => {
                "A username is only sent over STARTTLS or TLS, so nothing was sent."
            }
            SendProblem::NoSignInMethod => {
                "The mail server offers no way to sign in that this server knows."
            }
            SendProblem::UnusableAddress => {
                "The mail server cannot take the sender's or the recipient's address."
            }
            SendProblem::RefusedForNow | SendProblem::RefusedForGood => match self.step {
                SendStep::Connect => "The mail server refused the connection.",
                SendStep::Tls => "The mail server refused to start TLS.",
                SendStep::SignIn => "The mail server refused the username or the password.",
                SendStep::Send => "The mail server refused the mail.",
            },
        }
    }
}

/// Sends mails.
#[async_trait]
pub trait MailSender: Send + Sync {
    /// Sends the mail with the settings, or says why not. It ends within a bounded time.
    async fn send(&self, settings: &EmailSettings, mail: &Mail) -> Result<(), SendFailure>;
}
