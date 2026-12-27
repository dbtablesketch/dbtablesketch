//! The bodies of the email settings endpoints.

use std::borrow::Cow;

use serde::Serialize;
use serde_json::{Map, Value};

use super::settings::{
    EmailProblem, EmailSettings, SmtpSecurity, StoredEmailSettings, is_host, is_sender_address,
    is_sender_name, is_sign_in_text,
};
use crate::config::SecretSetting;
use crate::error::FieldError;
use crate::features::instance::settings::unknown_setting_error;

/// The body of `PUT /api/instance/email`: any of the fields; one left out keeps its value. It can
/// hold the password, so it is never logged.
pub type EmailSettingsRequest = Map<String, Value>;

/// The answer of `GET` and `PUT /api/instance/email`. It never holds the password (SV-11.2).
#[derive(Debug, Serialize)]
pub struct EmailSettingsBody {
    /// Whether email is turned on.
    pub enabled: bool,
    /// The code of what keeps email from working although it is on, null when it works or is off.
    pub problem: Option<&'static str>,
    /// The mail server's host, empty when not set.
    pub host: String,
    /// The port.
    pub port: u16,
    /// `starttls`, `tls` or `none`.
    pub security: &'static str,
    /// The username, empty for a mail server without signing in.
    pub username: String,
    /// Whether there is a password that can be used.
    pub password_set: bool,
    /// The address mails come from, empty when not set.
    pub sender_address: String,
    /// The name mails come from, empty for none.
    pub sender_name: String,
    /// Whether `DBTABLESKETCH_PUBLIC_URL` is set, without which email cannot be turned on.
    pub public_url_set: bool,
    /// The fields the environment sets, which `PUT` refuses (SV-11.3).
    pub set_by_environment: Vec<&'static str>,
}

impl EmailSettingsBody {
    /// The answer for the settings in use.
    pub fn new(
        settings: EmailSettings,
        problem: Option<EmailProblem>,
        public_url_set: bool,
        set_by_environment: Vec<&'static str>,
    ) -> Self {
        Self {
            enabled: settings.enabled,
            problem: problem.map(EmailProblem::code),
            host: settings.server.host,
            port: settings.server.port,
            security: settings.server.security.name(),
            username: settings.username,
            password_set: settings.password.is_some(),
            sender_address: settings.sender_address,
            sender_name: settings.sender_name,
            public_url_set,
            set_by_environment,
        }
    }
}

/// The answer of `POST /api/instance/email/test`.
#[derive(Debug, Serialize)]
pub struct TestMailBody {
    /// The address the test mail went to.
    pub recipient: String,
}

/// The checked fields of a `PUT`, `None` for one left out.
#[derive(Debug, Default)]
pub struct EmailSettingsChanges {
    /// Whether email is on.
    pub enabled: Option<bool>,
    /// The mail server's host, empty for none.
    pub host: Option<String>,
    /// The port, `Some(None)` for the security's own.
    pub port: Option<Option<u16>>,
    /// How the connection is protected.
    pub security: Option<SmtpSecurity>,
    /// The username, empty for none.
    pub username: Option<String>,
    /// The password, `Some(None)` to forget the stored one.
    pub password: Option<Option<SecretSetting>>,
    /// The address mails come from, empty for none.
    pub sender_address: Option<String>,
    /// The name mails come from, empty for none.
    pub sender_name: Option<String>,
}

impl EmailSettingsChanges {
    /// Checks every field of the body and answers every refused one at once (SV-11.1).
    pub fn from_request(request: &EmailSettingsRequest) -> Result<Self, Vec<FieldError>> {
        let mut changes = Self::default();
        let mut field_errors = Vec::new();
        for (name, value) in request {
            if let Err(field_error) = changes.read_field(name, value) {
                field_errors.push(field_error);
            }
        }
        if field_errors.is_empty() {
            Ok(changes)
        } else {
            Err(field_errors)
        }
    }

    fn read_field(&mut self, name: &str, value: &Value) -> Result<(), FieldError> {
        match name {
            "enabled" => {
                let enabled = value.as_bool().ok_or(FieldError {
                    field: Cow::Borrowed("enabled"),
                    code: "setting_boolean_required",
                    message: "This is either true or false.",
                })?;
                self.enabled = Some(enabled);
            }
            "host" => {
                self.host = Some(trimmed_text(value, is_host).ok_or(FieldError {
                    field: Cow::Borrowed("host"),
                    code: "host_invalid",
                    message: "Enter a host name like smtp.example.com, without a port.",
                })?);
            }
            "port" => {
                self.port = Some(port_of(value).ok_or(FieldError {
                    field: Cow::Borrowed("port"),
                    code: "port_invalid",
                    message: "Enter a port from 1 to 65535.",
                })?);
            }
            "security" => {
                let security = value.as_str().and_then(SmtpSecurity::from_name);
                self.security = Some(security.ok_or(FieldError {
                    field: Cow::Borrowed("security"),
                    code: "security_invalid",
                    message: "The security is starttls, tls or none.",
                })?);
            }
            "username" => {
                self.username = Some(trimmed_text(value, is_sign_in_text).ok_or(FieldError {
                    field: Cow::Borrowed("username"),
                    code: "username_invalid",
                    message: "Enter a username without line breaks.",
                })?);
            }
            "password" => {
                self.password = Some(password_of(value).ok_or(FieldError {
                    field: Cow::Borrowed("password"),
                    code: "password_invalid",
                    message: "Enter a password without line breaks, or leave the field out.",
                })?);
            }
            "sender_address" => {
                let sender_address = trimmed_text(value, is_sender_address);
                self.sender_address = Some(sender_address.ok_or(FieldError {
                    field: Cow::Borrowed("sender_address"),
                    code: "sender_address_invalid",
                    message: "Enter an email address like name@example.com.",
                })?);
            }
            "sender_name" => {
                self.sender_name = Some(trimmed_text(value, is_sender_name).ok_or(FieldError {
                    field: Cow::Borrowed("sender_name"),
                    code: "sender_name_invalid",
                    message: "Enter a name of at most 100 characters without line breaks.",
                })?);
            }
            unknown_name => return Err(unknown_setting_error(unknown_name)),
        }
        Ok(())
    }

    /// Whether the change is about how the server signs in to the mail server.
    pub fn changes_sign_in(&self) -> bool {
        self.security.is_some() || self.username.is_some()
    }

    /// Writes every field but the password, which is encrypted for the server the others name.
    pub fn apply_without_password(&self, stored: &mut StoredEmailSettings) {
        if let Some(enabled) = self.enabled {
            stored.enabled = enabled;
        }
        if let Some(port) = self.port {
            stored.port = port;
        }
        if let Some(security) = self.security {
            stored.security = security;
        }
        for (new_text, stored_text) in [
            (&self.host, &mut stored.host),
            (&self.username, &mut stored.username),
            (&self.sender_address, &mut stored.sender_address),
            (&self.sender_name, &mut stored.sender_name),
        ] {
            if let Some(new_text) = new_text {
                stored_text.clone_from(new_text);
            }
        }
    }
}

/// A text without the white space around it, when it is empty or passes its check.
fn trimmed_text(value: &Value, is_valid: fn(&str) -> bool) -> Option<String> {
    let text = value.as_str()?.trim();
    (text.is_empty() || is_valid(text)).then(|| text.to_owned())
}

/// A port, or `Some(None)` for null.
fn port_of(value: &Value) -> Option<Option<u16>> {
    if value.is_null() {
        return Some(None);
    }
    let port = u16::try_from(value.as_u64()?).ok()?;
    (port > 0).then_some(Some(port))
}

/// A password as it was typed, or `Some(None)` for null. An empty text is refused, since it could
/// mean either "keep it" or "forget it".
fn password_of(value: &Value) -> Option<Option<SecretSetting>> {
    if value.is_null() {
        return Some(None);
    }
    let password = value.as_str()?;
    let is_valid = !password.is_empty() && is_sign_in_text(password);
    is_valid.then(|| Some(SecretSetting::new(password)))
}
