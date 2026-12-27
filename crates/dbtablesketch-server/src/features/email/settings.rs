//! The email settings (SV-11.1 to SV-11.3): what the admin's page stored, what the environment
//! gave, the two put together, and what keeps email from working.

use std::borrow::Cow;
use std::net::Ipv6Addr;

use lettre::Address;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::config::SecretSetting;
use crate::error::FieldError;
use crate::features::audit::event::AuditDetails;
use crate::features::instance::repository::SettingChange;
use crate::infrastructure::instance_key::{EncryptionError, InstanceKey};

/// The key of the one `instance_settings` row that holds the email settings. The registry of
/// instance settings does not have it, so `GET /api/instance/settings` never shows it.
pub const EMAIL_SETTINGS_KEY: &str = "email";

/// What the password is encrypted for, the first part of the cipher's associated data.
const PASSWORD_PURPOSE: &str = "email.password";

const HOST_MAX_CHARACTERS: usize = 253;
const ADDRESS_MAX_CHARACTERS: usize = 254;
const SENDER_NAME_MAX_CHARACTERS: usize = 100;
const SIGN_IN_MAX_CHARACTERS: usize = 1000;

/// How the connection to the mail server is protected.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum SmtpSecurity {
    /// A plain connection that must change to TLS before anything is sent.
    #[default]
    #[serde(rename = "starttls")]
    Starttls,
    /// TLS from the first byte.
    #[serde(rename = "tls")]
    Tls,
    /// No protection, for a mail server on the same machine or network.
    #[serde(rename = "none")]
    Unprotected,
}

impl SmtpSecurity {
    /// Every kind, in the order the settings page lists them.
    pub const ALL: [Self; 3] = [Self::Starttls, Self::Tls, Self::Unprotected];

    /// The name in the API, the settings and the database.
    pub fn name(self) -> &'static str {
        match self {
            Self::Starttls => "starttls",
            Self::Tls => "tls",
            Self::Unprotected => "none",
        }
    }

    /// The kind with this name, `None` for a name none has.
    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|kind| kind.name() == name)
    }

    /// The port mail servers take such connections on.
    pub fn default_port(self) -> u16 {
        match self {
            Self::Starttls => 587,
            Self::Tls => 465,
            Self::Unprotected => 25,
        }
    }
}

/// Whether the text can be a mail server: a host name or an IP address, without a port.
pub fn is_host(text: &str) -> bool {
    let is_name = !text.is_empty()
        && text.len() <= HOST_MAX_CHARACTERS
        && text
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || ".-_".contains(character));
    is_name || text.parse::<Ipv6Addr>().is_ok()
}

/// Whether the text can be the address mails come from.
pub fn is_sender_address(text: &str) -> bool {
    text.chars().count() <= ADDRESS_MAX_CHARACTERS && text.parse::<Address>().is_ok()
}

/// Whether the text can be the name mails come from: a line break could add a header.
pub fn is_sender_name(text: &str) -> bool {
    text.chars().count() <= SENDER_NAME_MAX_CHARACTERS && !text.chars().any(char::is_control)
}

/// Whether the text can be the username or the password of a mail server.
pub fn is_sign_in_text(text: &str) -> bool {
    text.chars().count() <= SIGN_IN_MAX_CHARACTERS && !text.chars().any(char::is_control)
}

/// The mail server and how it is reached. A password belongs to one of these.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SmtpServer {
    /// The host name or IP address, empty when there is none.
    pub host: String,
    /// The port.
    pub port: u16,
    /// How the connection is protected.
    pub security: SmtpSecurity,
}

impl SmtpServer {
    /// The cipher's associated data for this server's password, so that a stored password decrypts
    /// for no other server, wherever the change came from.
    fn password_purpose(&self) -> String {
        format!(
            "{PASSWORD_PURPOSE}\n{}\n{}\n{}",
            self.host,
            self.port,
            self.security.name()
        )
    }

    /// The password encrypted for this server.
    pub fn encrypt_password(
        &self,
        password: &SecretSetting,
        instance_key: &InstanceKey,
    ) -> Result<String, EncryptionError> {
        instance_key.encrypt(password.value(), &self.password_purpose())
    }
}

/// The settings from outside the page: `DBTABLESKETCH_SMTP_*`, their flags or the settings file.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct GivenEmailSettings {
    /// The mail server's host. Giving it turns email on.
    pub host: Option<String>,
    /// The port.
    pub port: Option<u16>,
    /// How the connection is protected.
    pub security: Option<SmtpSecurity>,
    /// The username.
    pub username: Option<String>,
    /// The password.
    pub password: Option<SecretSetting>,
    /// The address mails come from.
    pub sender_address: Option<String>,
    /// The name mails come from.
    pub sender_name: Option<String>,
}

impl GivenEmailSettings {
    /// The fields of `PUT /api/instance/email` that the page cannot change (SV-11.3). A password
    /// from here takes its whole server from here too: the admin of the page could otherwise have it
    /// sent to a server of their own.
    pub fn field_names(&self) -> Vec<&'static str> {
        let has_password = self.password.is_some();
        [
            ("enabled", self.host.is_some()),
            ("host", self.host.is_some() || has_password),
            ("port", self.port.is_some() || has_password),
            ("security", self.security.is_some() || has_password),
            ("username", self.username.is_some()),
            ("password", has_password),
            ("sender_address", self.sender_address.is_some()),
            ("sender_name", self.sender_name.is_some()),
        ]
        .into_iter()
        .filter_map(|(name, is_given)| is_given.then_some(name))
        .collect()
    }
}

/// The settings the page saved, as the `instance_settings` row holds them. Not `Debug`: nothing
/// needs to print the encrypted password.
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct StoredEmailSettings {
    /// Whether the admin turned email on.
    pub enabled: bool,
    /// The mail server's host, empty when not set.
    pub host: String,
    /// The port, `None` for the security's own.
    pub port: Option<u16>,
    /// How the connection is protected.
    pub security: SmtpSecurity,
    /// The username, empty for a mail server without signing in.
    pub username: String,
    /// The password, encrypted for its server.
    pub encrypted_password: Option<String>,
    /// The address mails come from, empty when not set.
    pub sender_address: String,
    /// The name mails come from, empty for none.
    pub sender_name: String,
}

/// What keeps email that is turned on from working.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EmailProblem {
    /// No mail server.
    HostRequired,
    /// No address to send from.
    SenderAddressRequired,
    /// A password without a username.
    UsernameRequired,
    /// A username over a connection without protection (SV-11.5).
    InsecureSignIn,
    /// A username without a password, also when the stored one was encrypted with another key or
    /// for another server.
    PasswordRequired,
    /// No `DBTABLESKETCH_PUBLIC_URL`, which the links in mails start with.
    PublicUrlRequired,
}

impl EmailProblem {
    /// The stable code the API answers with.
    pub fn code(self) -> &'static str {
        match self {
            Self::HostRequired => "host_required",
            Self::SenderAddressRequired => "sender_address_required",
            Self::UsernameRequired => "username_required",
            Self::InsecureSignIn => "insecure_sign_in",
            Self::PasswordRequired => "password_required",
            Self::PublicUrlRequired => "public_url_required",
        }
    }

    /// The field error of a problem that is one field left empty, `None` for the others, which have
    /// error codes of their own.
    pub fn field_error(self) -> Option<FieldError> {
        let (field, message) = match self {
            Self::HostRequired => ("host", "Enter the mail server's host."),
            Self::SenderAddressRequired => {
                ("sender_address", "Enter the address the mails come from.")
            }
            Self::UsernameRequired => ("username", "Enter the username of this password."),
            Self::InsecureSignIn | Self::PasswordRequired | Self::PublicUrlRequired => {
                return None;
            }
        };
        Some(FieldError {
            field: Cow::Borrowed(field),
            code: self.code(),
            message,
        })
    }
}

/// The email settings in use: the given ones, then the stored ones, then the defaults.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EmailSettings {
    /// Whether email is turned on. It works only without a [`Self::problems`] entry.
    pub enabled: bool,
    /// The mail server.
    pub server: SmtpServer,
    /// The username, empty for a mail server without signing in.
    pub username: String,
    /// The password, when there is one that belongs to the server.
    pub password: Option<SecretSetting>,
    /// The address mails come from, empty when not set.
    pub sender_address: String,
    /// The name mails come from, empty for none.
    pub sender_name: String,
}

impl EmailSettings {
    /// Puts the settings together. A stored password that does not decrypt counts as not entered.
    pub fn new(
        given: &GivenEmailSettings,
        stored: &StoredEmailSettings,
        instance_key: &InstanceKey,
    ) -> Self {
        let server = server_in_use(given, stored);
        let password = given.password.clone().or_else(|| {
            let encrypted_password = stored.encrypted_password.as_deref()?;
            instance_key
                .decrypt(encrypted_password, &server.password_purpose())
                .map(SecretSetting::new)
        });
        let text_in_use = |given_text: &Option<String>, stored_text: &str| {
            given_text.clone().unwrap_or_else(|| stored_text.to_owned())
        };
        Self {
            enabled: given.host.is_some() || stored.enabled,
            server,
            username: text_in_use(&given.username, &stored.username),
            password,
            sender_address: text_in_use(&given.sender_address, &stored.sender_address),
            sender_name: text_in_use(&given.sender_name, &stored.sender_name),
        }
    }

    /// Every setting that is another one in `after`, for the audit log. A name, an address and the
    /// password say only that they changed (SV-12.3).
    pub fn changes_to(&self, after: &Self) -> Vec<SettingChange> {
        let shown_values = |settings: &Self| -> [(&'static str, Value); 4] {
            [
                ("enabled", json!(settings.enabled)),
                ("host", json!(settings.server.host)),
                ("port", json!(settings.server.port)),
                ("security", json!(settings.server.security.name())),
            ]
        };
        let shown_changes = shown_values(self)
            .into_iter()
            .zip(shown_values(after))
            .filter(|(old, new)| old != new)
            .map(|((name, old_value), (_, new_value))| {
                (name, AuditDetails::setting_value(old_value, new_value))
            });
        let hidden_changes = [
            ("username", self.username != after.username),
            ("password", self.password != after.password),
            (
                "sender_address",
                self.sender_address != after.sender_address,
            ),
            ("sender_name", self.sender_name != after.sender_name),
        ]
        .into_iter()
        .filter(|(_, is_changed)| *is_changed)
        .map(|(name, _)| (name, AuditDetails::none()));
        shown_changes
            .chain(hidden_changes)
            .map(|(name, details)| SettingChange {
                key: format!("{EMAIL_SETTINGS_KEY}.{name}"),
                details,
            })
            .collect()
    }

    /// Whether a username would be sent over a connection without protection (SV-11.5).
    pub fn is_sign_in_insecure(&self) -> bool {
        self.server.security == SmtpSecurity::Unprotected && !self.username.is_empty()
    }

    /// Everything that would keep email from working, the first to solve first.
    pub fn problems(&self, has_public_url: bool) -> Vec<EmailProblem> {
        let has_username = !self.username.is_empty();
        let has_password = self.password.is_some();
        [
            (EmailProblem::HostRequired, self.server.host.is_empty()),
            (
                EmailProblem::SenderAddressRequired,
                self.sender_address.is_empty(),
            ),
            (
                EmailProblem::UsernameRequired,
                has_password && !has_username,
            ),
            (EmailProblem::InsecureSignIn, self.is_sign_in_insecure()),
            (
                EmailProblem::PasswordRequired,
                has_username && !has_password,
            ),
            (EmailProblem::PublicUrlRequired, !has_public_url),
        ]
        .into_iter()
        .filter_map(|(problem, is_there)| is_there.then_some(problem))
        .collect()
    }
}

/// The server in use. With a given password no part of it comes from the page.
fn server_in_use(given: &GivenEmailSettings, stored: &StoredEmailSettings) -> SmtpServer {
    let not_stored = StoredEmailSettings::default();
    let stored = if given.password.is_some() {
        &not_stored
    } else {
        stored
    };
    let security = given.security.unwrap_or(stored.security);
    SmtpServer {
        host: given.host.clone().unwrap_or_else(|| stored.host.clone()),
        port: given
            .port
            .or(stored.port)
            .unwrap_or_else(|| security.default_port()),
        security,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_host_is_a_name_or_an_address_without_a_port() {
        for host in [
            "smtp.example.com",
            "localhost",
            "192.0.2.1",
            "2001:db8::1",
            "mail_1",
        ] {
            assert!(is_host(host), "{host}");
        }
        for text in [
            "",
            "smtp.example.com:587",
            "smtp://example.com",
            "a b",
            "a\r\nb",
            "user@example.com",
        ] {
            assert!(!is_host(text), "{text:?}");
        }
        assert!(!is_host(&"a".repeat(HOST_MAX_CHARACTERS + 1)));
    }

    #[test]
    fn a_line_break_is_in_no_sender_and_no_sign_in() {
        assert!(is_sender_address("diagrams@example.com"));
        for text in [
            "",
            "diagrams",
            "a@example.com\r\nBcc: b@example.com",
            "A <a@example.com>",
        ] {
            assert!(!is_sender_address(text), "{text:?}");
        }
        assert!(is_sender_name("Ada's \"diagrams\""));
        assert!(!is_sender_name("Diagrams\r\nBcc: b@example.com"));
        assert!(!is_sign_in_text("one\0two"));
    }
}
