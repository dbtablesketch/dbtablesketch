//! The bodies of the single sign-on settings endpoints.

use std::borrow::Cow;

use serde::Serialize;
use serde_json::{Map, Value};

use super::settings::{
    SingleSignOnProblem, SingleSignOnSettings, StoredSingleSignOnSettings, is_button_name,
    is_claim_text, is_client_text, is_issuer, session_hours_of,
};
use crate::config::SecretSetting;
use crate::error::FieldError;
use crate::features::instance::settings::unknown_setting_error;

/// The body of `PUT /api/instance/single-sign-on`: any of the fields; one left out keeps its value. It
/// can hold the client secret, so it is never logged.
pub type SingleSignOnSettingsRequest = Map<String, Value>;

/// The answer of `GET` and `PUT /api/instance/single-sign-on`. It never holds the client secret
/// (TM-08.1).
#[derive(Debug, Serialize)]
pub struct SingleSignOnSettingsBody {
    /// The code of what keeps signing in at the provider from working, null when it works or no
    /// provider is set.
    pub problem: Option<&'static str>,
    /// The provider's issuer, empty for no provider.
    pub issuer: String,
    /// The client id, empty when not set.
    pub client_id: String,
    /// Whether there is a client secret that can be used.
    pub client_secret_set: bool,
    /// The provider's name on the button, empty for the default.
    pub button_name: String,
    /// Whether a sign-in makes an account.
    pub sso_creates_accounts: bool,
    /// The claim everybody needs, empty for none.
    pub required_claim: String,
    /// The value it needs.
    pub required_claim_value: String,
    /// The claim that names the teams, empty for none.
    pub sso_groups_claim: String,
    /// The hours a session from the provider lasts.
    pub sso_session_hours: u16,
    /// Whether people can sign in with a password.
    pub password_sign_in: bool,
    /// How many people who are not suspended have not connected their account to the provider yet, for the
    /// dialog that turns passwords off (TM-08.8); null without a provider.
    pub people_not_connected: Option<i64>,
    /// Whether `DBTABLESKETCH_PUBLIC_URL` is set, without which no provider can be set.
    pub public_url_set: bool,
    /// The address the provider sends people back to, which the admin enters there; null without a public
    /// URL.
    pub redirect_address: Option<String>,
    /// The fields the environment sets, which `PUT` refuses.
    pub set_by_environment: Vec<&'static str>,
}

impl SingleSignOnSettingsBody {
    /// The answer for the settings in use.
    pub fn new(
        settings: SingleSignOnSettings,
        problem: Option<SingleSignOnProblem>,
        people_not_connected: Option<i64>,
        redirect_address: Option<String>,
        set_by_environment: Vec<&'static str>,
    ) -> Self {
        Self {
            problem: problem.map(SingleSignOnProblem::code),
            issuer: settings.client.issuer,
            client_id: settings.client.client_id,
            client_secret_set: settings.client_secret.is_some(),
            button_name: settings.button_name,
            sso_creates_accounts: settings.creates_accounts,
            required_claim: settings.required_claim,
            required_claim_value: settings.required_claim_value,
            sso_groups_claim: settings.groups_claim,
            sso_session_hours: settings.session_hours,
            password_sign_in: settings.password_sign_in,
            people_not_connected,
            public_url_set: redirect_address.is_some(),
            redirect_address,
            set_by_environment,
        }
    }
}

/// The checked fields of a `PUT`, `None` for one left out.
#[derive(Debug, Default)]
pub struct SingleSignOnSettingsChanges {
    /// The provider's issuer, empty for no provider.
    pub issuer: Option<String>,
    /// The client id, empty for none.
    pub client_id: Option<String>,
    /// The client secret, `Some(None)` to forget the stored one.
    pub client_secret: Option<Option<SecretSetting>>,
    /// The provider's name on the button, empty for the default.
    pub button_name: Option<String>,
    /// Whether a sign-in makes an account.
    pub creates_accounts: Option<bool>,
    /// The claim everybody needs, empty for none.
    pub required_claim: Option<String>,
    /// The value it needs.
    pub required_claim_value: Option<String>,
    /// The claim that names the teams, empty for none.
    pub groups_claim: Option<String>,
    /// The hours a session from the provider lasts.
    pub session_hours: Option<u16>,
    /// Whether people can sign in with a password.
    pub password_sign_in: Option<bool>,
}

impl SingleSignOnSettingsChanges {
    /// Checks every field of the body and answers every refused one at once.
    pub fn from_request(request: &SingleSignOnSettingsRequest) -> Result<Self, Vec<FieldError>> {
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
            "issuer" => {
                self.issuer = Some(trimmed_text(value, is_issuer).ok_or(FieldError {
                    field: Cow::Borrowed("issuer"),
                    code: "issuer_invalid",
                    message: "Enter the provider's address, which starts with https://, without a \
                              query. Only one on this machine may start with http://.",
                })?);
            }
            "client_id" => {
                self.client_id = Some(trimmed_text(value, is_client_text).ok_or(FieldError {
                    field: Cow::Borrowed("client_id"),
                    code: "client_id_invalid",
                    message: "Enter the client id without line breaks.",
                })?);
            }
            "client_secret" => {
                self.client_secret = Some(client_secret_of(value).ok_or(FieldError {
                    field: Cow::Borrowed("client_secret"),
                    code: "client_secret_invalid",
                    message: "Enter the client secret without line breaks, or leave the field out.",
                })?);
            }
            "button_name" => {
                self.button_name = Some(trimmed_text(value, is_button_name).ok_or(FieldError {
                    field: Cow::Borrowed("button_name"),
                    code: "button_name_invalid",
                    message: "Enter a name of at most 50 characters without line breaks.",
                })?);
            }
            "sso_creates_accounts" => {
                self.creates_accounts = Some(boolean_of(value, "sso_creates_accounts")?);
            }
            "required_claim" => {
                self.required_claim = Some(claim_text_of(value, "required_claim")?);
            }
            "required_claim_value" => {
                self.required_claim_value = Some(claim_text_of(value, "required_claim_value")?);
            }
            "sso_groups_claim" => {
                self.groups_claim = Some(claim_text_of(value, "sso_groups_claim")?);
            }
            "sso_session_hours" => {
                let session_hours = value.as_u64().and_then(session_hours_of);
                self.session_hours = Some(session_hours.ok_or(FieldError {
                    field: Cow::Borrowed("sso_session_hours"),
                    code: "session_hours_invalid",
                    message: "Enter a whole number of hours from 1 to 720.",
                })?);
            }
            "password_sign_in" => {
                self.password_sign_in = Some(boolean_of(value, "password_sign_in")?);
            }
            unknown_name => return Err(unknown_setting_error(unknown_name)),
        }
        Ok(())
    }

    /// Whether the change is about the provider or this server's client there.
    pub fn changes_client(&self) -> bool {
        self.issuer.is_some() || self.client_id.is_some() || self.client_secret.is_some()
    }

    /// Writes every field but the client secret, which is encrypted for the client the others name.
    pub fn apply_without_client_secret(&self, stored: &mut StoredSingleSignOnSettings) {
        for (new_text, stored_text) in [
            (&self.issuer, &mut stored.issuer),
            (&self.client_id, &mut stored.client_id),
            (&self.button_name, &mut stored.button_name),
            (&self.required_claim, &mut stored.required_claim),
            (&self.required_claim_value, &mut stored.required_claim_value),
            (&self.groups_claim, &mut stored.sso_groups_claim),
        ] {
            if let Some(new_text) = new_text {
                stored_text.clone_from(new_text);
            }
        }
        for (new_switch, stored_switch) in [
            (self.creates_accounts, &mut stored.sso_creates_accounts),
            (self.password_sign_in, &mut stored.password_sign_in),
        ] {
            if let Some(new_switch) = new_switch {
                *stored_switch = new_switch;
            }
        }
        if let Some(session_hours) = self.session_hours {
            stored.sso_session_hours = session_hours;
        }
    }
}

/// A text without the white space around it, when it is empty or passes its check.
fn trimmed_text(value: &Value, is_valid: fn(&str) -> bool) -> Option<String> {
    let text = value.as_str()?.trim();
    (text.is_empty() || is_valid(text)).then(|| text.to_owned())
}

fn claim_text_of(value: &Value, field_name: &'static str) -> Result<String, FieldError> {
    trimmed_text(value, is_claim_text).ok_or(FieldError {
        field: Cow::Borrowed(field_name),
        code: "claim_invalid",
        message: "Enter at most 500 characters without line breaks.",
    })
}

fn boolean_of(value: &Value, field_name: &'static str) -> Result<bool, FieldError> {
    value.as_bool().ok_or(FieldError {
        field: Cow::Borrowed(field_name),
        code: "setting_boolean_required",
        message: "This is either true or false.",
    })
}

/// A client secret as it was typed, or `Some(None)` for null. An empty text is refused, since it could
/// mean either "keep it" or "forget it".
fn client_secret_of(value: &Value) -> Option<Option<SecretSetting>> {
    if value.is_null() {
        return Some(None);
    }
    let client_secret = value.as_str()?;
    let is_valid = !client_secret.is_empty() && is_client_text(client_secret);
    is_valid.then(|| Some(SecretSetting::new(client_secret)))
}
